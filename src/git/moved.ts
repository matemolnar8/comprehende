import type { DiffFile, LiveHunk } from "../schema/types.ts";

/** Git `--color-moved=blocks` ignores a block under 20 alphanumeric characters. */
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
  addStart: number;
  delRun: Run;
  delStart: number;
  length: number;
  score: number;
  order: number;
};

type SlotHit = { run: Run; index: number };

function isBetterMatch(a: Match, b: Match): boolean {
  if (a.score !== b.score) return a.score > b.score;
  if (a.length !== b.length) return a.length > b.length;
  return a.order < b.order;
}

function siftDown(heap: Match[], startIndex: number): void {
  let index = startIndex;
  while (true) {
    const current = heap[index];
    if (!current) return;

    const leftIndex = index * 2 + 1;
    const rightIndex = index * 2 + 2;
    let bestIndex = index;
    let best = current;

    const left = heap[leftIndex];
    if (left && isBetterMatch(left, best)) {
      bestIndex = leftIndex;
      best = left;
    }

    const right = heap[rightIndex];
    if (right && isBetterMatch(right, best)) {
      bestIndex = rightIndex;
      best = right;
    }

    if (bestIndex === index) return;
    heap[index] = best;
    heap[bestIndex] = current;
    index = bestIndex;
  }
}

function pushMatch(heap: Match[], match: Match): void {
  heap.push(match);
  let index = heap.length - 1;
  while (index > 0) {
    const parentIndex = (index - 1) >> 1;
    const current = heap[index];
    const parent = heap[parentIndex];
    if (!current || !parent || !isBetterMatch(current, parent)) break;
    heap[index] = parent;
    heap[parentIndex] = current;
    index = parentIndex;
  }
}

function popBestMatch(heap: Match[]): Match | undefined {
  const best = heap[0];
  const last = heap.pop();
  if (!best) return undefined;
  if (heap.length > 0 && last) {
    heap[0] = last;
    siftDown(heap, 0);
  }
  return best;
}

function findNextUnused(nextUnused: Int32Array, index: number): number {
  let root = index;
  while (true) {
    const next = nextUnused[root];
    if (next === undefined || next === root) break;
    root = next;
  }

  let current = index;
  while (current !== root) {
    const next = nextUnused[current];
    if (next === undefined) break;
    nextUnused[current] = root;
    current = next;
  }
  return root;
}

function countAlnum(text: string): number {
  let count = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if ((code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122)) {
      count++;
    }
  }
  return count;
}

function buildRuns(files: readonly DiffFile[], kind: "add" | "del"): Run[] {
  const runs: Run[] = [];

  for (const file of files) {
    const path = kind === "del" ? (file.oldPath ?? file.path) : file.path;
    for (const hunk of file.hunks) {
      let currentSlots: Slot[] | undefined;

      for (const [index, line] of hunk.lines.entries()) {
        const lineNumber = kind === "add" ? line.newNumber : line.oldNumber;
        if (line.kind !== kind || lineNumber === null) {
          currentSlots = undefined;
          continue;
        }
        if (!currentSlots) {
          currentSlots = [];
          runs.push({ slots: currentSlots, remaining: 0, nextUnused: new Int32Array(0) });
        }
        currentSlots.push({
          path,
          line: lineNumber,
          text: line.text,
          alnum: countAlnum(line.text),
          sameRun: 1,
          hunk,
          index,
          used: false,
        });
      }
    }
  }

  for (const run of runs) {
    const { slots } = run;
    run.remaining = slots.length;
    run.nextUnused = Int32Array.from({ length: slots.length + 1 }, (_, i) => i);
    for (let i = slots.length - 2; i >= 0; i--) {
      const slot = slots[i];
      const nextSlot = slots[i + 1];
      if (slot && nextSlot && slot.text === nextSlot.text) {
        slot.sameRun = nextSlot.sameRun + 1;
      }
    }
  }

  return runs;
}

function appendHit(map: Map<string, SlotHit[]>, text: string, hit: SlotHit): void {
  const existing = map.get(text);
  if (existing) existing.push(hit);
  else map.set(text, [hit]);
}

function markSlotUsed(run: Run, index: number): void {
  const slot = run.slots[index];
  if (!slot || slot.used) return;
  slot.used = true;
  run.remaining--;
  run.nextUnused[index] = index + 1;
}

function applyMovedMatch(match: Match): void {
  const { addRun, addStart, delRun, delStart, length } = match;
  for (let offset = 0; offset < length; offset++) {
    const addSlot = addRun.slots[addStart + offset];
    const delSlot = delRun.slots[delStart + offset];
    if (!addSlot || !delSlot) continue;

    markSlotUsed(addRun, addStart + offset);
    markSlotUsed(delRun, delStart + offset);

    const addLine = addSlot.hunk.lines[addSlot.index];
    const delLine = delSlot.hunk.lines[delSlot.index];
    if (addLine) addLine.moved = { path: delSlot.path, line: delSlot.line };
    if (delLine) delLine.moved = { path: addSlot.path, line: addSlot.line };
  }
}

/**
 * Mark add/delete lines that are the same block elsewhere in this diff.
 * Same rule as `git diff --color-moved=blocks`: exact text, at least 20
 * alphanumeric characters in the block. Does not change patch text.
 */
export function markMovedLines(files: readonly DiffFile[]): void {
  const deletedRuns = buildRuns(files, "del");
  const addedRuns = buildRuns(files, "add");
  if (deletedRuns.length === 0 || addedRuns.length === 0) return;

  const allDeleted = new Map<string, SlotHit[]>();
  const runStarts = new Map<string, SlotHit[]>();
  for (const run of deletedRuns) {
    let previousText: string | undefined;
    for (const [index, slot] of run.slots.entries()) {
      const hit: SlotHit = { run, index };
      appendHit(allDeleted, slot.text, hit);
      if (index === 0 || previousText !== slot.text) {
        appendHit(runStarts, slot.text, hit);
      }
      previousText = slot.text;
    }
  }

  const heap: Match[] = [];
  let order = 0;

  for (const addRun of addedRuns) {
    const addSlots = addRun.slots;
    for (let addStart = 0; addStart < addSlots.length; addStart++) {
      const firstAdd = addSlots[addStart];
      if (!firstAdd) continue;

      const prevAddText = addStart > 0 ? addSlots[addStart - 1]?.text : undefined;
      const repeatsPrevious = prevAddText === firstAdd.text;
      const candidates = (repeatsPrevious ? runStarts : allDeleted).get(firstAdd.text) ?? [];

      for (const { run: delRun, index: delStart } of candidates) {
        const delSlots = delRun.slots;
        // Skip non-maximal starts; any maximal match split by a higher-scoring claim re-enqueues its unused segments below.
        if (
          !repeatsPrevious &&
          addStart > 0 &&
          delStart > 0 &&
          prevAddText === delSlots[delStart - 1]?.text
        ) {
          continue;
        }

        let length = 0;
        let score = 0;
        while (addStart + length < addSlots.length && delStart + length < delSlots.length) {
          const addSlot = addSlots[addStart + length];
          const delSlot = delSlots[delStart + length];
          if (!addSlot || !delSlot || addSlot.text !== delSlot.text) break;

          const step = Math.min(addSlot.sameRun, delSlot.sameRun);
          score += step * addSlot.alnum;
          length += step;
        }

        if (length > 0 && score >= MOVED_MIN_ALNUM) {
          heap.push({ addRun, addStart, delRun, delStart, length, score, order: order++ });
        }
      }
    }
  }

  for (let i = (heap.length >> 1) - 1; i >= 0; i--) {
    siftDown(heap, i);
  }

  while (heap.length > 0) {
    const match = popBestMatch(heap);
    if (!match) break;

    const { addRun, addStart, delRun, delStart, length } = match;
    if (addRun.remaining === 0 || delRun.remaining === 0) continue;

    let offset = 0;
    let wholeMatchUnused = false;

    while (offset < length) {
      const addSlot = addRun.slots[addStart + offset];
      const delSlot = delRun.slots[delStart + offset];
      if (!addSlot || !delSlot || addSlot.used || delSlot.used) {
        offset = Math.max(
          offset + 1,
          findNextUnused(addRun.nextUnused, addStart + offset) - addStart,
          findNextUnused(delRun.nextUnused, delStart + offset) - delStart,
        );
        continue;
      }

      const segmentStart = offset;
      let segmentScore = 0;
      while (offset < length) {
        const segAdd = addRun.slots[addStart + offset];
        const segDel = delRun.slots[delStart + offset];
        if (!segAdd || !segDel || segAdd.used || segDel.used) break;
        segmentScore += segAdd.alnum;
        offset++;
      }

      if (segmentStart === 0 && offset === length) {
        wholeMatchUnused = true;
        break;
      }

      const segmentLength = offset - segmentStart;
      if (segmentLength > 0 && segmentScore >= MOVED_MIN_ALNUM) {
        pushMatch(heap, {
          addRun,
          addStart: addStart + segmentStart,
          delRun,
          delStart: delStart + segmentStart,
          length: segmentLength,
          score: segmentScore,
          order: match.order,
        });
      }
    }

    if (wholeMatchUnused) {
      applyMovedMatch(match);
    }
  }
}
