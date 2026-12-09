import type { DiffFile, LiveHunk } from "../schema/types.ts";

/** Git `--color-moved=plain` ignores a block under 20 alphanumeric characters. */
const MOVED_MIN_ALNUM = 20;

type Slot = {
  path: string;
  line: number;
  text: string;
  alnum: number;
  sameRun: number;
  hunk: LiveHunk;
  index: number;
  used: boolean;
};

type Run = {
  slots: Slot[];
  remaining: number;
  /** Path-compressed jump table: `findNextUnused(nextUnused, i)` returns the smallest unused index >= i (or `slots.length`). */
  nextUnused: Int32Array;
};

type Match = {
  addRun: Run;
  ai: number;
  delRun: Run;
  di: number;
  len: number;
  score: number;
  order: number;
};

/**
 * Mark add/delete lines that are the same block elsewhere in this diff.
 * Same rule as `git diff --color-moved=plain`: exact text, at least 20
 * alphanumeric characters in the block. Does not change patch text.
 */
export function markMovedLines(files: readonly DiffFile[]): void {
  const deleted = runs(files, "del");
  const added = runs(files, "add");
  if (deleted.length === 0 || added.length === 0) {
    return;
  }
  const delIndex = indexByText(deleted);

  const heap: Match[] = [];
  let nextOrder = 0;

  for (const addRun of added) {
    const addSlots = addRun.slots;
    for (let ai = 0; ai < addSlots.length; ai++) {
      const start = addSlots[ai];
      if (start === undefined) {
        continue;
      }
      const prevAddText = ai > 0 ? addSlots[ai - 1]?.text : undefined;
      const sameAsPrev = prevAddText === start.text;
      const candidates = sameAsPrev
        ? delIndex.starts.get(start.text)
        : delIndex.all.get(start.text);
      if (candidates === undefined) {
        continue;
      }
      for (const candidate of candidates) {
        const delRun = candidate.run;
        const delSlots = delRun.slots;
        const di = candidate.index;
        // Skip non-maximal starts; any maximal match split by a higher-scoring claim re-enqueues its unused segments below.
        if (!sameAsPrev && ai > 0 && di > 0 && prevAddText === delSlots[di - 1]?.text) {
          continue;
        }
        let len = 0;
        let score = 0;
        while (ai + len < addSlots.length && di + len < delSlots.length) {
          const add = addSlots[ai + len];
          const del = delSlots[di + len];
          if (add === undefined || del === undefined || add.text !== del.text) {
            break;
          }
          const step = Math.min(add.sameRun, del.sameRun);
          score += step * add.alnum;
          len += step;
        }
        if (len > 0 && score >= MOVED_MIN_ALNUM) {
          heap.push({ addRun, ai, delRun, di, len, score, order: nextOrder++ });
        }
      }
    }
  }

  heapify(heap);

  while (heap.length > 0) {
    const match = heapPop(heap);
    if (match === undefined) {
      break;
    }
    const { addRun, ai, delRun, di, len } = match;
    if (addRun.remaining === 0 || delRun.remaining === 0) {
      continue;
    }
    const addSlots = addRun.slots;
    const delSlots = delRun.slots;
    let k = 0;
    let claimedWhole = false;
    while (k < len) {
      const add = addSlots[ai + k];
      const del = delSlots[di + k];
      if (add === undefined || del === undefined || add.used || del.used) {
        const nextA = findNextUnused(addRun.nextUnused, ai + k) - ai;
        const nextD = findNextUnused(delRun.nextUnused, di + k) - di;
        k = Math.max(k + 1, nextA, nextD);
        continue;
      }
      const segStart = k;
      let segScore = 0;
      while (k < len) {
        const curAdd = addSlots[ai + k];
        const curDel = delSlots[di + k];
        if (curAdd === undefined || curDel === undefined || curAdd.used || curDel.used) {
          break;
        }
        segScore += curAdd.alnum;
        k += 1;
      }
      if (segStart === 0 && k === len) {
        claimedWhole = true;
        break;
      }
      const segLen = k - segStart;
      if (segLen > 0 && segScore >= MOVED_MIN_ALNUM) {
        heapPush(heap, {
          addRun,
          ai: ai + segStart,
          delRun,
          di: di + segStart,
          len: segLen,
          score: segScore,
          order: match.order,
        });
      }
    }
    if (claimedWhole) {
      for (let i = 0; i < len; i++) {
        const add = addSlots[ai + i];
        const del = delSlots[di + i];
        if (add === undefined || del === undefined) {
          continue;
        }
        markUsed(addRun, ai + i);
        markUsed(delRun, di + i);
        const addLine = add.hunk.lines[add.index];
        const delLine = del.hunk.lines[del.index];
        if (addLine !== undefined) {
          addLine.moved = { path: del.path, line: del.line };
        }
        if (delLine !== undefined) {
          delLine.moved = { path: add.path, line: add.line };
        }
      }
    }
  }
}

function findNextUnused(nextUnused: Int32Array, index: number): number {
  let root = index;
  while (true) {
    const next = nextUnused[root];
    if (next === undefined || next === root) {
      break;
    }
    root = next;
  }
  let cur = index;
  while (cur !== root) {
    const next = nextUnused[cur];
    nextUnused[cur] = root;
    if (next === undefined) {
      break;
    }
    cur = next;
  }
  return root;
}

function markUsed(run: Run, index: number): void {
  const slot = run.slots[index];
  if (slot === undefined || slot.used) {
    return;
  }
  slot.used = true;
  run.remaining -= 1;
  run.nextUnused[index] = index + 1;
}

function betterMatch(a: Match, b: Match): boolean {
  if (a.score !== b.score) {
    return a.score > b.score;
  }
  if (a.len !== b.len) {
    return a.len > b.len;
  }
  return a.order < b.order;
}

function heapify(heap: Match[]): void {
  for (let i = Math.floor(heap.length / 2) - 1; i >= 0; i--) {
    siftDown(heap, i);
  }
}

function heapPush(heap: Match[], item: Match): void {
  heap.push(item);
  let i = heap.length - 1;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    const cur = heap[i];
    const par = heap[parent];
    if (cur === undefined || par === undefined || !betterMatch(cur, par)) {
      break;
    }
    heap[i] = par;
    heap[parent] = cur;
    i = parent;
  }
}

function heapPop(heap: Match[]): Match | undefined {
  const top = heap[0];
  const last = heap.pop();
  if (heap.length > 0 && last !== undefined) {
    heap[0] = last;
    siftDown(heap, 0);
  }
  return top;
}

function siftDown(heap: Match[], start: number): void {
  let i = start;
  const n = heap.length;
  while (true) {
    const left = i * 2 + 1;
    const right = left + 1;
    let best = i;
    const bestItem = heap[best];
    const leftItem = left < n ? heap[left] : undefined;
    if (leftItem !== undefined && bestItem !== undefined && betterMatch(leftItem, bestItem)) {
      best = left;
    }
    const nextBest = heap[best];
    const rightItem = right < n ? heap[right] : undefined;
    if (rightItem !== undefined && nextBest !== undefined && betterMatch(rightItem, nextBest)) {
      best = right;
    }
    if (best === i) {
      break;
    }
    const cur = heap[i];
    const swap = heap[best];
    if (cur === undefined || swap === undefined) {
      break;
    }
    heap[i] = swap;
    heap[best] = cur;
    i = best;
  }
}

function runs(files: readonly DiffFile[], kind: "add" | "del"): Run[] {
  const out: Run[] = [];
  for (const file of files) {
    for (const hunk of file.hunks) {
      let current: Slot[] | undefined;
      for (let index = 0; index < hunk.lines.length; index++) {
        const line = hunk.lines[index];
        if (line === undefined || line.kind !== kind) {
          current = undefined;
          continue;
        }
        const number = kind === "add" ? line.newNumber : line.oldNumber;
        if (number === null) {
          current = undefined;
          continue;
        }
        const slot: Slot = {
          path: kind === "del" ? (file.oldPath ?? file.path) : file.path,
          line: number,
          text: line.text,
          alnum: alnumCount(line.text),
          sameRun: 1,
          hunk,
          index,
          used: false,
        };
        if (current === undefined) {
          current = [];
          out.push({ slots: current, remaining: 0, nextUnused: new Int32Array(0) });
        }
        current.push(slot);
      }
    }
  }
  for (const run of out) {
    const { slots } = run;
    run.remaining = slots.length;
    const nextUnused = new Int32Array(slots.length + 1);
    for (let i = 0; i <= slots.length; i++) {
      nextUnused[i] = i;
    }
    run.nextUnused = nextUnused;
    for (let i = slots.length - 2; i >= 0; i--) {
      const cur = slots[i];
      const next = slots[i + 1];
      if (cur !== undefined && next !== undefined && cur.text === next.text) {
        cur.sameRun = next.sameRun + 1;
      }
    }
  }
  return out;
}

type Hit = { run: Run; index: number };

function indexByText(runs: Run[]): {
  all: Map<string, Hit[]>;
  starts: Map<string, Hit[]>;
} {
  const all = new Map<string, Hit[]>();
  const starts = new Map<string, Hit[]>();
  const push = (map: Map<string, Hit[]>, text: string, hit: Hit): void => {
    const list = map.get(text);
    if (list === undefined) {
      map.set(text, [hit]);
    } else {
      list.push(hit);
    }
  };
  for (const run of runs) {
    const { slots } = run;
    for (let index = 0; index < slots.length; index++) {
      const slot = slots[index];
      if (slot === undefined) {
        continue;
      }
      const hit: Hit = { run, index };
      push(all, slot.text, hit);
      if (index === 0 || slots[index - 1]?.text !== slot.text) {
        push(starts, slot.text, hit);
      }
    }
  }
  return { all, starts };
}

function alnumCount(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if ((code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122)) {
      count += 1;
    }
  }
  return count;
}
