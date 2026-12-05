import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { readKey, writeKey } from "./storage.ts";
import {
  commentsStorageKey,
  parseStoredComments,
  type CommentTarget,
  type ReviewComment,
} from "./review-comments.ts";

type ReviewCommentsValue = {
  comments: readonly ReviewComment[];
  add: (target: CommentTarget, body: string) => void;
  edit: (id: string, body: string) => void;
  remove: (id: string) => void;
  clear: () => void;
};

const ReviewCommentsContext = createContext<ReviewCommentsValue | null>(null);

/** The user's comments live in this browser, one list per pinned base and head. */
export function ReviewCommentsProvider(props: {
  baseSha: string;
  headSha: string;
  children: ReactNode;
}) {
  const key = commentsStorageKey(props.baseSha, props.headSha);
  const [comments, setComments] = useState(() => readComments(key));

  useEffect(() => {
    setComments(readComments(key));
  }, [key]);

  const value = useMemo(() => {
    const update = (change: (comments: readonly ReviewComment[]) => ReviewComment[]) =>
      setComments((current) => {
        const next = change(current);
        writeKey(localStorage, key, JSON.stringify(next));
        return next;
      });
    return {
      comments,
      add: (target: CommentTarget, body: string) =>
        update((list) => [...list, { id: nextId(list), target, body }]),
      edit: (id: string, body: string) =>
        update((list) =>
          list.map((comment) => (comment.id === id ? { ...comment, body } : comment)),
        ),
      remove: (id: string) => update((list) => list.filter((comment) => comment.id !== id)),
      clear: () => update(() => []),
    };
  }, [comments, key]);

  return (
    <ReviewCommentsContext.Provider value={value}>{props.children}</ReviewCommentsContext.Provider>
  );
}

export function useReviewComments(): ReviewCommentsValue {
  const value = useContext(ReviewCommentsContext);
  if (value === null) {
    throw new Error("useReviewComments must be used within ReviewCommentsProvider");
  }
  return value;
}

function readComments(key: string): ReviewComment[] {
  return parseStoredComments(readKey(localStorage, key));
}

function nextId(comments: readonly ReviewComment[]): string {
  const max = Math.max(0, ...comments.map((comment) => Number.parseInt(comment.id, 10) || 0));
  return String(max + 1);
}
