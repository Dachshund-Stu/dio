import { Link, createFileRoute } from "@tanstack/react-router";
import { Bookmark, LayoutList, Settings, SquareStack, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { AppShell } from "@/components/vocab/AppShell";
import { WordCard } from "@/components/vocab/WordCard";
import { isWrong, sortWrong, wrongWords, type WrongSort } from "@/lib/vocab/logic";
import { useVocab } from "@/lib/vocab/store";
import type { Word } from "@/lib/vocab/types";
import { cn } from "@/lib/utils";

type Filter = "all" | "wrong" | "bookmark";
type View = "card" | "list";

const searchSchema = z.object({
  filter: z.string().optional(),
  view: z.string().optional(),
  sort: z.string().optional(),
});

export const Route = createFileRoute("/")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "나만의 영단어장" },
      { name: "description", content: "토익 단어를 카드로 넘기며 외우는 나만의 영단어장" },
      { property: "og:title", content: "나만의 영단어장" },
      { property: "og:description", content: "토익 단어를 카드로 넘기며 외우는 나만의 영단어장" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

/** Leaves default values out of the URL. */
function buildSearch(filter: Filter, view: View, sort: WrongSort) {
  return {
    ...(filter !== "all" ? { filter } : {}),
    ...(view !== "card" ? { view } : {}),
    ...(sort !== "count" ? { sort } : {}),
  };
}

function Index() {
  const search = Route.useSearch();
  const filter: Filter =
    search.filter === "wrong" || search.filter === "bookmark" ? search.filter : "all";
  const view: View = search.view === "list" ? "list" : "card";
  const sort: WrongSort = search.sort === "recent" ? "recent" : "count";
  const { words } = useVocab();
  const wrongCount = wrongWords(words).length;

  const chips: { value: Filter; label: string }[] = [
    { value: "all", label: "전체" },
    { value: "wrong", label: "틀린 단어" },
    { value: "bookmark", label: "북마크" },
  ];

  return (
    <AppShell>
      <header className="flex shrink-0 items-center justify-between gap-1 px-4 pt-4">
        <div className="flex min-w-0 items-center gap-1.5">
          {chips.map((chip) => (
            <Link
              key={chip.value}
              to="/"
              replace
              search={buildSearch(chip.value, view, sort)}
              aria-current={filter === chip.value ? "page" : undefined}
              className={cn(
                "flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold transition-colors",
                filter === chip.value
                  ? "bg-primary text-primary-foreground"
                  : "bg-card text-body",
              )}
            >
              {chip.label}
              {chip.value === "wrong" && wrongCount > 0 ? (
                <span
                  data-testid="wrong-badge"
                  className={cn(
                    "flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold",
                    filter === "wrong"
                      ? "bg-primary-foreground text-primary"
                      : "bg-destructive text-destructive-foreground",
                  )}
                >
                  {wrongCount}
                </span>
              ) : null}
            </Link>
          ))}
        </div>
        <div className="flex shrink-0 items-center">
          <Link
            to="/"
            replace
            search={buildSearch(filter, view === "card" ? "list" : "card", sort)}
            aria-label={view === "card" ? "리스트로 보기" : "카드로 보기"}
            className="flex size-9 items-center justify-center rounded-full text-muted-foreground"
          >
            {view === "card" ? (
              <LayoutList className="size-5" aria-hidden />
            ) : (
              <SquareStack className="size-5" aria-hidden />
            )}
          </Link>
          <Link
            to="/settings"
            aria-label="설정"
            className="flex size-9 items-center justify-center rounded-full text-muted-foreground"
          >
            <Settings className="size-5" aria-hidden />
          </Link>
        </div>
      </header>

      {filter === "wrong" ? (
        <div className="mx-4 mt-3 grid shrink-0 grid-cols-2 rounded-xl bg-muted p-1">
          {(
            [
              ["count", "누적 오답순"],
              ["recent", "최신 오답순"],
            ] as const
          ).map(([value, label]) => (
            <Link
              key={value}
              to="/"
              replace
              search={buildSearch(filter, view, value)}
              aria-current={sort === value ? "true" : undefined}
              className={cn(
                "flex h-8 items-center justify-center rounded-lg text-[13px] font-semibold transition-colors",
                sort === value ? "bg-card text-foreground shadow-xs" : "text-muted-foreground",
              )}
            >
              {label}
            </Link>
          ))}
        </div>
      ) : null}

      <Deck key={`${filter}-${sort}`} filter={filter} view={view} sort={sort} />
    </AppShell>
  );
}

function wordsFor(words: Word[], filter: Filter, sort: WrongSort): Word[] {
  if (filter === "wrong") return sortWrong(wrongWords(words), sort);
  if (filter === "bookmark") return words.filter((w) => w.bookmarked);
  return words;
}

const EMPTY: Record<Filter, { title: string; hint: string }> = {
  all: { title: "단어가 없어요", hint: "아래 단어 추가 버튼으로 첫 단어를 넣어보세요." },
  wrong: { title: "틀린 단어가 없어요 🎉", hint: "'몰라요'를 누르거나 퀴즈에서 틀리면 여기에 쌓여요." },
  bookmark: { title: "북마크한 단어가 없어요", hint: "카드 오른쪽 위 책갈피를 눌러 모아보세요." },
};

function Deck({ filter, view, sort }: { filter: Filter; view: View; sort: WrongSort }) {
  const { words, ready, actions } = useVocab();
  const [index, setIndex] = useState(0);
  const [turn, setTurn] = useState(0);

  // The order is fixed while studying so a card does not jump when its counts change.
  const idsKey = words.map((w) => w.id).join(",");
  const order = useMemo(
    () => wordsFor(words, filter, sort).map((w) => w.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [idsKey, filter, sort, ready],
  );
  const byId = new Map(words.map((w) => [w.id, w]));
  const deck = order
    .map((id) => byId.get(id))
    .filter((w): w is Word => w !== undefined && (filter !== "wrong" || isWrong(w)));

  if (deck.length === 0) {
    const empty = EMPTY[filter];
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-8 text-center">
        <p className="text-lg font-bold text-foreground">{empty.title}</p>
        <p className="text-sm leading-relaxed text-muted-foreground">{empty.hint}</p>
      </div>
    );
  }

  if (view === "list") {
    return (
      <ul className="mt-3 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-4 pb-4">
        {deck.map((word) => (
          <li
            key={word.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1 rounded-2xl bg-card px-4 py-3"
          >
            <div className="min-w-0">
              <p className="flex items-center gap-2">
                <span className="truncate text-[17px] font-bold text-foreground">{word.word}</span>
                {isWrong(word) ? (
                  <span className="shrink-0 rounded-full bg-destructive-soft px-2 py-0.5 text-[11px] font-semibold text-destructive">
                    오답 {word.wrongCount}
                  </span>
                ) : null}
              </p>
              <p className="truncate text-sm text-body">{word.meaning || "뜻 자동완성 대기 중"}</p>
            </div>
            <div className="flex shrink-0 items-center">
              <button
                type="button"
                aria-pressed={word.bookmarked}
                aria-label={`${word.word} 북마크`}
                onClick={() => actions.toggleBookmark(word.id)}
                className="flex size-9 items-center justify-center rounded-full"
              >
                <Bookmark
                  className={cn(
                    "size-5",
                    word.bookmarked ? "fill-primary text-primary" : "text-muted-foreground",
                  )}
                  aria-hidden
                />
              </button>
              <button
                type="button"
                aria-label={`${word.word} 삭제`}
                onClick={() => actions.removeWord(word.id)}
                className="flex size-9 items-center justify-center rounded-full text-muted-foreground"
              >
                <Trash2 className="size-[18px]" aria-hidden />
              </button>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  const position = index % deck.length;
  const current = deck[position];
  if (!current) return null;

  const next = () => {
    setIndex(position + 1);
    setTurn((value) => value + 1);
  };
  const miss = () => {
    actions.markWrong(current.id);
    next();
  };
  const know = () => {
    if (filter === "wrong") {
      // The card leaves the deck, so the same position already shows the next one.
      actions.graduate(current.id);
      toast("🎓 졸업 완료!");
      setIndex(position);
      setTurn((value) => value + 1);
      return;
    }
    next();
  };

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col px-4 py-3">
        <WordCard
          key={`${current.id}-${turn}`}
          word={current}
          position={`${position + 1} / ${deck.length}`}
          showWrongCount={filter === "wrong"}
          onToggleBookmark={() => actions.toggleBookmark(current.id)}
        />
      </div>
      <div className="grid shrink-0 grid-cols-2 gap-3 px-4 pb-4">
        <button
          type="button"
          onClick={miss}
          className="h-14 rounded-2xl bg-destructive-soft text-[17px] font-bold text-destructive transition-transform active:scale-[0.98]"
        >
          {filter === "wrong" ? (
            "또 틀림"
          ) : (
            <>
              몰라요 <span className="text-sm font-medium opacity-70">(오답)</span>
            </>
          )}
        </button>
        <button
          type="button"
          onClick={know}
          className="h-14 rounded-2xl bg-primary text-[17px] font-bold text-primary-foreground transition-transform active:scale-[0.98]"
        >
          알아요{" "}
          <span className="text-sm font-medium opacity-80">
            {filter === "wrong" ? "(졸업!)" : "(다음)"}
          </span>
        </button>
      </div>
    </>
  );
}
