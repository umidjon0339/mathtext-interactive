"use client";

import { useEffect, useState, useRef } from "react";
import { InlineMath } from "react-katex";
import Confetti from "react-confetti";
import { evaluate } from "mathjs";
import "katex/dist/katex.min.css";
import {
  BookOpen, Lightbulb, Volume2, ChevronDown, Search,
  ClipboardCheck, Target, Columns, Minimize2, Maximize2, Minus, Plus, MoreHorizontal,
  Sun, Moon, Eye, Languages, BookA, List, ArrowUp, Check,
  X, ChevronLeft, ChevronRight, ImageIcon
} from "lucide-react";

// ---------- Types ----------
type MultilingualString = Record<string, string>;

interface InlinePlain { type: "plain"; text: string }
interface InlineTerm { type: "term"; id: string; display: string }
interface InlineMathNode { type: "math"; latex: string }
interface InlineStyled { type: "bold" | "italic" | "underline"; text: InlineNode[] }
interface InlineHighlight { type: "highlight"; text: InlineNode[] }

type InlineNode = InlinePlain | InlineTerm | InlineMathNode | InlineStyled | InlineHighlight;

interface BlockBase { type: string; id?: string | number }

interface LearningTargetBlock extends BlockBase { type: "learning_target"; target: Record<string, InlineNode[]>; success_criteria?: Record<string, InlineNode[][]>; }
interface ExploreItBlock extends BlockBase { type: "explore_it"; header?: { title: MultilingualString }; margin_content?: BlockBase[]; body: BlockBase[]; }
interface LessonConceptBlock extends BlockBase { type: "lesson_concept"; title: MultilingualString; margin_content?: BlockBase[]; body: BlockBase[]; }
interface ExampleBlock extends BlockBase { type: "example_block"; has_video?: boolean; label: MultilingualString; title: MultilingualString; margin_content?: BlockBase[]; body: BlockBase[]; hints?: Record<string, InlineNode[][]>; }
interface SelfAssessmentBlock extends BlockBase { type: "self_assessment_block"; title: MultilingualString; rating_scale: { value: number; text: MultilingualString }[]; body: BlockBase[]; }
interface ParagraphBlock extends BlockBase { type: "paragraph"; text: Record<string, InlineNode[]>; }
interface InstructionTextBlock extends BlockBase { type: "instruction_text"; text: Record<string, InlineNode[]>; }
interface BulletListBlock extends BlockBase { type: "bullet_list"; items: Record<string, InlineNode[]>[]; }
interface EquationGridBlock extends BlockBase { type: "equation_grid"; columns: number; align: "left" | "center"; items: { id: string; latex: string }[]; }
interface QuestionGridBlock extends BlockBase { type: "question_grid"; columns: number; items: { id: string; label: string; latex: string; expected?: string }[]; }
interface CardTilesBlock extends BlockBase { type: "card_tiles"; tiles: { id: string; latex: string }[]; }
interface WorkedSolutionsBlock extends BlockBase { type: "worked_solutions"; steps: { label?: string; expression?: string; work: { line: string; explanation: Record<string, InlineNode[]> }[] }[]; }
interface KeyIdeasBoxBlock extends BlockBase { type: "key_ideas_box"; style?: string; title: MultilingualString; concepts: { subtitle: MultilingualString; matrix: { label: MultilingualString; text?: Record<string, InlineNode[]>; latex?: string; translations?: Record<string, { latex: string }> }[]; content?: BlockBase[]; }[]; }
interface VocabularyBoxBlock extends BlockBase { type: "vocabulary_box"; icon?: string; title: MultilingualString; terms: { term: MultilingualString; reference: string }[]; }
interface StudyTipBoxBlock extends BlockBase { type: "study_tip_box"; icon?: string; title: MultilingualString; text: Record<string, InlineNode[]>; }
interface MtrBadgeBlock extends BlockBase { type: "mtr_badge"; id: number; badge: string; prompt: Record<string, InlineNode[]>; }
interface ImageBlock extends BlockBase { type: "image"; src: string; style?: string; alt: MultilingualString; }
interface VideoBlock extends BlockBase { type: "video"; src: string; poster?: string; }
interface TaskBlock extends BlockBase { type: "task_block"; label?: string; level: number; instruction: Record<string, InlineNode[]>; content?: BlockBase[]; }
interface PropertyMatrixBlock extends BlockBase {
  type: "property_matrix";
  rows: {
    label: MultilingualString;
    text?: Record<string, InlineNode[]>;
    latex?: string;
    translations?: Record<string, { latex: string }>;
  }[];
}

type Block = LearningTargetBlock | ExploreItBlock | LessonConceptBlock | ExampleBlock | SelfAssessmentBlock | ParagraphBlock | InstructionTextBlock | BulletListBlock | EquationGridBlock | QuestionGridBlock | CardTilesBlock | WorkedSolutionsBlock | KeyIdeasBoxBlock | VocabularyBoxBlock | StudyTipBoxBlock | MtrBadgeBlock | ImageBlock | VideoBlock | TaskBlock | PropertyMatrixBlock;

interface Lesson { id: string; title: MultilingualString; langs: string[]; blocks: Block[]; }
interface DictionaryEntry { id: string; word: MultilingualString; definition: MultilingualString; images: string[]; examples: Record<string, string[]>; relatedConcepts: string[]; }
type Dictionary = Record<string, DictionaryEntry>;

// ---------- Helpers ----------
// Text in the chosen language, falling back to English.
function pickLang<T>(obj: Record<string, T> | undefined, lang: string): T | undefined {
  return obj?.[lang] || obj?.en;
}
// ---------- FIXED TermTooltip ----------
function TermTooltip({ entry, lang, dictionary, onTermClick, children }: { entry: DictionaryEntry; lang: string; dictionary: Dictionary; onTermClick: (id: string) => void; children: React.ReactNode }) {
  const [show, setShow] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const tooltipRef = useRef<HTMLDivElement>(null);
  const hideTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleEnter = () => {
    if (hideTimeout.current) clearTimeout(hideTimeout.current);
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const tw = 340, th = 260;
    let top = rect.bottom + 8, left = rect.left + rect.width / 2 - tw / 2;
    if (top + th > window.innerHeight - 10) top = rect.top - th - 8;
    if (left < 8) left = 8;
    if (left + tw > window.innerWidth - 8) left = window.innerWidth - tw - 8;
    setPos({ top, left });
    setShow(true);
  };
  const handleLeave = () => { hideTimeout.current = setTimeout(() => setShow(false), 200); };

  // ✅ Guaranteed to be a string array (not undefined)
  const examples = (pickLang(entry.examples, lang) || pickLang(entry.examples, "en") || []) as string[];

  return (
    <span className="relative inline" onMouseEnter={handleEnter} onMouseLeave={handleLeave}>
      <button ref={buttonRef} onClick={() => onTermClick(entry.id)} className="font-semibold underline decoration-dotted underline-offset-2 text-primary-600 hover:text-primary-800">
        {children}
      </button>
      {show && (
        <div ref={tooltipRef} className="fixed z-[100] bg-surface-container-lowest border border-border rounded-2xl shadow-2xl p-4 w-80 text-sm" style={{ top: `${pos.top}px`, left: `${pos.left}px` }} onMouseEnter={() => hideTimeout.current && clearTimeout(hideTimeout.current)} onMouseLeave={handleLeave}>
          {entry.images?.[0] && <img src={entry.images[0]} alt="" className="w-full h-32 object-contain rounded-lg mb-3 bg-surface" />}
          <div className="flex items-center justify-between mb-2">
            <p className="font-bold text-on-surface">{entry.word[lang] || entry.word.en || entry.word.uz || entry.word.ru}</p>
            <button onClick={(e) => { e.stopPropagation(); onTermClick(entry.id); }} className="text-xs text-primary-600 hover:underline"><BookOpen className="w-4 h-4" /></button>
          </div>
          <p className="text-on-surface-variant leading-relaxed">{pickLang(entry.definition, lang) || pickLang(entry.definition, "en")}</p>
          {examples.length > 0 && <p className="text-xs text-on-surface-variant mt-2 italic">e.g., {examples[0]}</p>}
        </div>
      )}
    </span>
  );
}

// ---------- InlineText ----------
function InlineText({ nodes, dictionary, onTermClick, lang }: { nodes: InlineNode[]; dictionary: Dictionary; onTermClick: (id: string) => void; lang: string }) {
  if (!nodes) return null;
  return (
    <>
      {nodes.map((node, i) => {
        if (node.type === "term") {
          const entry = dictionary[node.id];
          if (!entry) return <span key={i}>{node.display}</span>;
          return <TermTooltip key={i} entry={entry} lang={lang} dictionary={dictionary} onTermClick={onTermClick}>{node.display}</TermTooltip>;
        }
        if (node.type === "math") return <InlineMath key={i} math={node.latex} />;
        if (node.type === "plain") return <span key={i}>{node.text}</span>;
        if (node.type === "bold") return <strong key={i}><InlineText nodes={node.text} dictionary={dictionary} onTermClick={onTermClick} lang={lang} /></strong>;
        if (node.type === "italic") return <em key={i}><InlineText nodes={node.text} dictionary={dictionary} onTermClick={onTermClick} lang={lang} /></em>;
        if (node.type === "underline") return <u key={i}><InlineText nodes={node.text} dictionary={dictionary} onTermClick={onTermClick} lang={lang} /></u>;
        if (node.type === "highlight") return <mark key={i} className="bg-accent-100 rounded px-1.5 py-0.5"><InlineText nodes={node.text} dictionary={dictionary} onTermClick={onTermClick} lang={lang} /></mark>;
        return null;
      })}
    </>
  );
}

// ---------- Shared styles & small helpers ----------
// Reading text: serif, comfortable size, limited line length — like a printed page.
const PROSE = "font-serif text-[1.0625rem] leading-[1.8] text-on-surface max-w-[68ch]";

// Equations shown on their own line use display style (bigger fractions, roots).
const DisplayMath = ({ latex }: { latex: string }) => <InlineMath math={`\\displaystyle ${latex}`} />;

function isCorrectAnswer(answer: string, expected: string): boolean {
  const given = answer.trim();
  if (!given) return false;
  try {
    const a = evaluate(given.replace(/\\/g, ""));
    const b = evaluate(expected.replace(/\\/g, ""));
    if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-9;
  } catch {
    // Not a plain number — fall back to comparing the text.
  }
  return given.replace(/\s+/g, "") === expected.replace(/\s+/g, "");
}

function findDictionaryId(dictionary: Dictionary, term: MultilingualString) {
  return Object.keys(dictionary).find((k) => ["en", "uz", "ru"].some((code) => term[code] && dictionary[k].word[code] === term[code]));
}

function speakEnglish(word?: string) {
  if (!word || !window.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(word);
  utterance.lang = "en-US";
  speechSynthesis.speak(utterance);
}

// ---------- Layout building blocks ----------
function CollapseButton({ collapsed, onClick }: { collapsed: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} aria-expanded={!collapsed} title={collapsed ? "Expand" : "Collapse"} className="shrink-0 rounded-full p-1.5 text-on-surface-variant transition hover:bg-surface-container-high hover:text-on-surface">
      <ChevronDown className={`h-5 w-5 transition-transform ${collapsed ? "" : "rotate-180"}`} />
    </button>
  );
}

// One consistent heading style for every top-level section of the lesson.
function Section({ icon, label, title, collapsed, onToggle, children }: { icon: React.ReactNode; label: string; title?: React.ReactNode; collapsed: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <section>
      <header className="mb-6 flex items-end justify-between gap-4 border-b border-border pb-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-primary-700">{icon}{label}</p>
          {title && <h2 className="mt-1.5 text-2xl font-bold leading-tight text-on-surface sm:text-[1.75rem]">{title}</h2>}
        </div>
        <CollapseButton collapsed={collapsed} onClick={onToggle} />
      </header>
      {!collapsed && children}
    </section>
  );
}

// Main text with a margin column on wide screens (like a textbook's side notes).
function WithMargin({ margin, compact, children }: { margin?: React.ReactNode; compact?: boolean; children: React.ReactNode }) {
  if (!margin) return <>{children}</>;
  if (compact) return <>{children}<aside className="mt-6 space-y-3">{margin}</aside></>;
  return (
    <div className="grid gap-x-10 gap-y-6 xl:grid-cols-[minmax(0,1fr)_14rem]">
      <div className="min-w-0">{children}</div>
      <aside className="space-y-3 xl:sticky xl:top-24 xl:self-start">{margin}</aside>
    </div>
  );
}

function MarginNote({ icon, label, children }: { icon: React.ReactNode; label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-surface-container-low p-4">
      <p className="flex items-center gap-1.5 text-[0.7rem] font-bold uppercase tracking-wider text-primary-700">{icon}{label}</p>
      <div className="mt-2 text-sm leading-relaxed text-on-surface-variant">{children}</div>
    </div>
  );
}

function ResultMark({ correct }: { correct: boolean }) {
  return correct
    ? <Check className="h-4 w-4 text-accent-900" aria-label="Correct" />
    : <X className="h-4 w-4 text-error" aria-label="Incorrect" />;
}

// Answer box for a single question outside of a self-assessment.
function AnswerField({ expected, label }: { expected: string; label: string }) {
  const [value, setValue] = useState("");
  const [result, setResult] = useState<boolean | null>(null);
  return (
    <form onSubmit={(e) => { e.preventDefault(); setResult(isCorrectAnswer(value, expected)); }} className="flex items-center gap-2">
      <input value={value} onChange={(e) => { setValue(e.target.value); setResult(null); }} aria-label={`Answer ${label}`} placeholder="Your answer" className="w-full max-w-48 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-sm outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-500/30" />
      <button type="submit" className="rounded-lg bg-primary-700 px-3 py-2 text-xs font-semibold text-on-primary transition hover:opacity-90">Check</button>
      {result !== null && <ResultMark correct={result} />}
    </form>
  );
}

// ---------- Worked solution, revealed one step at a time ----------
function WorkedSolutions({ block, dictionary, onTermClick, lang }: { block: WorkedSolutionsBlock; dictionary: Dictionary; onTermClick: (id: string) => void; lang: string }) {
  // How many lines of each solution are visible (0 = hidden).
  const [shown, setShown] = useState<Record<number, number>>({});
  const setCount = (idx: number, count: number) => setShown((prev) => ({ ...prev, [idx]: count }));

  return (
    <div className="space-y-3">
      {block.steps.map((step, idx) => {
        const total = step.work.length;
        const count = shown[idx] ?? 0;
        const btn = "rounded-lg px-3 py-1.5 text-xs font-semibold transition";
        return (
          <div key={idx} className="rounded-xl border border-border bg-surface-container-lowest p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-baseline gap-2 text-lg">
                {step.label && <span className="font-bold text-primary-700">{step.label}</span>}
                {step.expression && <DisplayMath latex={step.expression} />}
              </div>
              <div className="flex items-center gap-2">
                {count > 0 && <span className="text-xs text-on-surface-variant">Step {count} of {total}</span>}
                {count < total && (
                  <button onClick={() => setCount(idx, count + 1)} className={`${btn} bg-primary-700 text-on-primary hover:opacity-90`}>
                    {count === 0 ? "Show solution" : "Next step"}
                  </button>
                )}
                {count > 0 && count < total && (
                  <button onClick={() => setCount(idx, total)} className={`${btn} text-primary-700 hover:bg-primary-50`}>Show all</button>
                )}
                {count > 0 && (
                  <button onClick={() => setCount(idx, 0)} className={`${btn} text-on-surface-variant hover:bg-surface-container-high`}>Hide</button>
                )}
              </div>
            </div>
            {count > 0 && (
              <ol className="mt-4 space-y-3 border-t border-border pt-4">
                {step.work.slice(0, count).map((line, j) => (
                  <li key={j} className="grid items-baseline gap-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:gap-6">
                    <div className="overflow-x-auto overflow-y-hidden text-lg"><DisplayMath latex={line.line} /></div>
                    <p className="font-serif text-[0.95rem] leading-relaxed text-on-surface-variant">
                      <InlineText nodes={pickLang(line.explanation, lang) ?? []} dictionary={dictionary} onTermClick={onTermClick} lang={lang} />
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---------- Self-assessment: rating + questions ----------
function SelfAssessmentBlockView({ block, dictionary, onTermClick, lang }: { block: SelfAssessmentBlock; dictionary: Dictionary; onTermClick: (id: string) => void; lang: string }) {
  const [rating, setRating] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);

  const gradable = block.body.flatMap((b) => (b.type === "question_grid" ? (b as QuestionGridBlock).items.filter((i) => i.expected) : []));
  const correctCount = gradable.filter((q) => isCorrectAnswer(answers[q.id] ?? "", q.expected!)).length;

  const handleCheck = () => {
    setChecked(true);
    if (gradable.length > 0 && correctCount === gradable.length) {
      setShowConfetti(true);
      setTimeout(() => setShowConfetti(false), 5000);
    }
  };

  return (
    <div>
      {showConfetti && <Confetti recycle={false} numberOfPieces={200} />}
      <p className="mb-2 text-sm font-medium text-on-surface-variant">How well do you understand this?</p>
      <div className="mb-8 flex flex-wrap gap-2">
        {block.rating_scale.map((r) => {
          const selected = rating === r.value;
          return (
            <button key={r.value} onClick={() => setRating(r.value)} aria-pressed={selected} className={`inline-flex items-center gap-2 rounded-full border py-1 pl-1 pr-3.5 text-sm transition ${selected ? "border-primary-600 bg-primary-50 font-semibold text-on-surface" : "border-border text-on-surface-variant hover:border-outline"}`}>
              <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${selected ? "bg-primary-700 text-on-primary" : "bg-surface-container-high text-on-surface"}`}>{r.value}</span>
              {pickLang(r.text, lang)}
            </button>
          );
        })}
      </div>

      <div className="space-y-5">
        {block.body.map((b, i) => {
          if (b.type !== "question_grid") return <BlockRenderer key={i} block={b as Block} dictionary={dictionary} onTermClick={onTermClick} lang={lang} />;
          const grid = b as QuestionGridBlock;
          return (
            <div key={i} className={`grid grid-cols-1 gap-3 ${grid.columns === 2 ? "md:grid-cols-2" : ""}`}>
              {grid.items.map((item) => (
                <div key={item.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-container-lowest px-4 py-3">
                  <div className="flex min-w-0 items-baseline gap-3">
                    <span className="font-bold text-primary-700">{item.label}</span>
                    <span className="min-w-0 overflow-x-auto overflow-y-hidden text-lg"><DisplayMath latex={item.latex} /></span>
                  </div>
                  {item.expected && (
                    <div className="flex items-center gap-2">
                      <input value={answers[item.id] ?? ""} onChange={(e) => setAnswers((prev) => ({ ...prev, [item.id]: e.target.value }))} aria-label={`Answer ${item.label}`} placeholder="Your answer" className="w-40 rounded-lg border border-outline-variant bg-surface px-3 py-2 text-sm outline-none focus:border-primary-600 focus:ring-2 focus:ring-primary-500/30" />
                      {checked && <ResultMark correct={isCorrectAnswer(answers[item.id] ?? "", item.expected)} />}
                    </div>
                  )}
                </div>
              ))}
            </div>
          );
        })}
      </div>

      {gradable.length > 0 && (
        <div className="mt-6 flex items-center gap-4">
          <button onClick={handleCheck} className="rounded-lg bg-primary-700 px-5 py-2 text-sm font-semibold text-on-primary transition hover:opacity-90">Check answers</button>
          {checked && <p className="text-sm text-on-surface">You got <strong className="text-primary-700">{correctCount}</strong> of {gradable.length} correct</p>}
        </div>
      )}
    </div>
  );
}

// ---------- Rows of "label: content" (Words / Numbers / Algebra) ----------
function MatrixRows({ rows, dictionary, onTermClick, lang }: { rows: PropertyMatrixBlock["rows"]; dictionary: Dictionary; onTermClick: (id: string) => void; lang: string }) {
  return (
    <dl className="divide-y divide-border">
      {rows.map((row, j) => (
        <div key={j} className="grid gap-1 py-2.5 sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-4">
          <dt className="pt-0.5 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">{pickLang(row.label, lang)}</dt>
          <dd className="min-w-0 overflow-x-auto overflow-y-hidden py-1 text-on-surface">
            {row.text ? <span className="font-serif"><InlineText nodes={pickLang(row.text, lang) ?? []} dictionary={dictionary} onTermClick={onTermClick} lang={lang} /></span>
              : row.translations ? <DisplayMath latex={pickLang(row.translations, lang)?.latex ?? ""} />
              : row.latex ? <DisplayMath latex={row.latex} /> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}

// ---------- Block Renderer ----------
function BlockRenderer({ block, dictionary, onTermClick, lang, compact = false, globalCollapsed = false }: { block: Block; dictionary: Dictionary; onTermClick: (id: string) => void; lang: string; compact?: boolean; globalCollapsed?: boolean }) {
  const [localCollapsed, setLocalCollapsed] = useState(false);
  const [hintIndex, setHintIndex] = useState(0);
  const collapsed = globalCollapsed || localCollapsed;
  const toggle = () => setLocalCollapsed(!localCollapsed);

  const l = <T,>(obj?: Record<string, T>) => pickLang(obj, lang);
  const text = (nodes?: InlineNode[]) => <InlineText nodes={nodes ?? []} dictionary={dictionary} onTermClick={onTermClick} lang={lang} />;
  const renderAll = (blocks?: BlockBase[]) => blocks?.map((b, i) => <BlockRenderer key={i} block={b as Block} dictionary={dictionary} onTermClick={onTermClick} lang={lang} compact={compact} />);

  switch (block.type) {
    case "learning_target":
      return (
        <section className="rounded-2xl bg-primary-50 p-6 sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-primary-700"><Target className="h-4 w-4" /> Learning target</p>
            <CollapseButton collapsed={collapsed} onClick={toggle} />
          </div>
          {!collapsed && (
            <>
              <p className="mt-3 font-serif text-xl leading-relaxed text-on-surface sm:text-2xl">{text(l(block.target))}</p>
              {block.success_criteria && (
                <div className="mt-6">
                  <h3 className="mb-3 text-sm font-semibold text-on-surface">Success criteria</h3>
                  <ul className="space-y-2.5">
                    {l(block.success_criteria)?.map((crit, idx) => (
                      <li key={idx} className="flex items-start gap-3">
                        <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-700 text-on-primary"><Check className="h-3 w-3" /></span>
                        <span className="font-serif leading-relaxed text-on-surface">{text(crit)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </section>
      );

    case "vocabulary_box":
      return (
        <Section icon={<BookA className="h-4 w-4" />} label="Vocabulary" title={l(block.title) || "Key terms"} collapsed={collapsed} onToggle={toggle}>
          <dl className="divide-y divide-border">
            {block.terms.map((term, idx) => {
              const vocabId = findDictionaryId(dictionary, term.term);
              const entry = vocabId ? dictionary[vocabId] : null;
              return (
                <div key={idx} className="grid gap-1 py-3 sm:grid-cols-[12rem_minmax(0,1fr)_auto] sm:items-start sm:gap-6">
                  <dt>
                    <button onClick={() => vocabId && onTermClick(vocabId)} className="text-left font-semibold text-primary-700 underline decoration-primary-300 decoration-dashed underline-offset-4 hover:decoration-primary-700">{l(term.term)}</button>
                  </dt>
                  <dd className="font-serif leading-relaxed text-on-surface">{entry ? pickLang(entry.definition, lang) : ""}</dd>
                  <dd className="flex items-center gap-3 text-sm text-on-surface-variant">
                    <button onClick={() => speakEnglish(entry?.word.en || term.term.en)} className="rounded-full p-1 transition hover:bg-surface-container-high hover:text-primary-700" title="Listen"><Volume2 className="h-4 w-4" /></button>
                    <span className="italic">{term.reference}</span>
                  </dd>
                </div>
              );
            })}
          </dl>
        </Section>
      );

    case "explore_it":
      return (
        <Section icon={<Search className="h-4 w-4" />} label="Explore it" title={l(block.header?.title)} collapsed={collapsed} onToggle={toggle}>
          <WithMargin compact={compact} margin={block.margin_content?.length ? renderAll(block.margin_content) : undefined}>
            <div className="space-y-4">{renderAll(block.body)}</div>
          </WithMargin>
        </Section>
      );

    case "lesson_concept":
      return (
        <Section icon={<BookOpen className="h-4 w-4" />} label="Concept" title={l(block.title)} collapsed={collapsed} onToggle={toggle}>
          <WithMargin compact={compact} margin={block.margin_content?.length ? renderAll(block.margin_content) : undefined}>
            <div className="space-y-5">{renderAll(block.body)}</div>
          </WithMargin>
        </Section>
      );

    case "self_assessment_block":
      return (
        <Section icon={<ClipboardCheck className="h-4 w-4" />} label="Check yourself" title={l(block.title) || "Self-assessment"} collapsed={collapsed} onToggle={toggle}>
          <SelfAssessmentBlockView block={block} dictionary={dictionary} onTermClick={onTermClick} lang={lang} />
        </Section>
      );

    case "example_block": {
      const hints = l(block.hints);
      return (
        <div className="my-8 border-l-4 border-primary-500 pl-5 sm:pl-6">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary-700">{l(block.label)}</p>
              <h3 className="mt-1 text-lg font-semibold text-on-surface">{l(block.title)}</h3>
            </div>
            <CollapseButton collapsed={collapsed} onClick={toggle} />
          </div>
          {!collapsed && (
            <WithMargin compact={compact} margin={block.margin_content?.length ? renderAll(block.margin_content) : undefined}>
              {hints && hints.length > 0 && (
                <div className="mb-4">
                  <button onClick={() => setHintIndex((hintIndex + 1) % (hints.length + 1))} className="flex items-center gap-1.5 text-sm font-semibold text-primary-700 hover:underline">
                    <Lightbulb className="h-4 w-4" />
                    {hintIndex === 0 ? "Need a hint?" : hintIndex < hints.length ? "Next hint" : "Hide hints"}
                  </button>
                  {hintIndex > 0 && <div className="mt-2 rounded-lg bg-primary-50 p-3 font-serif text-on-surface">{text(hints[hintIndex - 1])}</div>}
                </div>
              )}
              <div className="space-y-4">{renderAll(block.body)}</div>
            </WithMargin>
          )}
        </div>
      );
    }

    case "key_ideas_box":
      return (
        <div className="my-8 rounded-2xl border border-primary-100 bg-primary-50 p-5 sm:p-6">
          <h3 className="mb-5 flex items-center gap-2 text-lg font-bold text-on-surface"><Lightbulb className="h-5 w-5 text-primary-700" />{l(block.title)}</h3>
          <div className="space-y-6">
            {block.concepts.map((concept, i) => (
              <div key={i}>
                <h4 className="mb-1 font-semibold text-primary-700">{l(concept.subtitle)}</h4>
                {concept.content ? <div className="space-y-3">{renderAll(concept.content)}</div>
                  : concept.matrix && <MatrixRows rows={concept.matrix} dictionary={dictionary} onTermClick={onTermClick} lang={lang} />}
              </div>
            ))}
          </div>
        </div>
      );

    case "property_matrix":
      return <MatrixRows rows={block.rows} dictionary={dictionary} onTermClick={onTermClick} lang={lang} />;

    case "paragraph":
      return <p className={PROSE}>{text(l(block.text))}</p>;

    case "instruction_text":
      return <p className={`${PROSE} mt-2 font-medium italic`}>{text(l(block.text))}</p>;

    case "bullet_list":
      return (
        <ul className={`${PROSE} list-disc space-y-2 pl-6 marker:text-primary-500`}>
          {block.items.map((item, i) => <li key={i} className="pl-1">{text(l(item))}</li>)}
        </ul>
      );

    case "equation_grid":
      return (
        <div className={`grid grid-cols-1 gap-3 ${block.columns === 2 ? "md:grid-cols-2" : ""} ${block.align === "center" ? "justify-items-center" : ""}`}>
          {block.items.map((item) => (
            <div key={item.id} className="overflow-x-auto overflow-y-hidden rounded-xl border border-border bg-surface-container-lowest px-4 py-3 text-lg">
              <DisplayMath latex={item.latex} />
            </div>
          ))}
        </div>
      );

    case "question_grid":
      return (
        <div className={`grid grid-cols-1 gap-x-10 gap-y-5 ${block.columns === 2 ? "md:grid-cols-2" : ""}`}>
          {block.items.map((item) => (
            <div key={item.id}>
              <div className="flex min-w-0 items-baseline gap-3">
                <span className="min-w-6 text-right font-bold text-primary-700">{item.label}</span>
                <span className="min-w-0 overflow-x-auto overflow-y-hidden text-lg"><DisplayMath latex={item.latex} /></span>
              </div>
              {item.expected && <div className="mt-2 pl-9"><AnswerField expected={item.expected} label={item.label} /></div>}
            </div>
          ))}
        </div>
      );

    case "card_tiles":
      return (
        <div className="flex flex-wrap gap-3">
          {block.tiles.map((tile) => (
            <div key={tile.id} className="flex h-14 min-w-14 items-center justify-center rounded-lg border border-border bg-surface-container-lowest px-4 text-lg shadow-sm">
              <DisplayMath latex={tile.latex} />
            </div>
          ))}
        </div>
      );

    case "worked_solutions":
      return <WorkedSolutions block={block} dictionary={dictionary} onTermClick={onTermClick} lang={lang} />;

    case "study_tip_box":
      return <MarginNote icon={<Lightbulb className="h-3.5 w-3.5" />} label={l(block.title) || "Study tip"}>{text(l(block.text))}</MarginNote>;

    case "mtr_badge":
      return <MarginNote icon={<Target className="h-3.5 w-3.5" />} label={block.badge}>{text(l(block.prompt))}</MarginNote>;

    case "image":
      return <img src={block.src} alt={l(block.alt) ?? ""} className="h-auto max-w-full rounded-xl" />;

    case "video":
      return <video controls src={block.src} poster={block.poster} className="w-full rounded-xl" />;

    case "task_block":
      return (
        <div className="flex gap-3">
          {block.label && <span className="w-6 shrink-0 text-right text-lg font-bold leading-[1.6] text-primary-700">{block.label}</span>}
          <div className="min-w-0 flex-1 space-y-3">
            <p className={PROSE}>{text(l(block.instruction))}</p>
            {renderAll(block.content)}
          </div>
        </div>
      );

    default:
      return <div className="text-sm text-error">Unknown block type: {(block as BlockBase).type}</div>;
  }
}


// ---------- Dictionary Modal ----------
function DictionaryModal({ termId, dictionary, onClose, onTermClick, currentLang }: { termId: string; dictionary: Dictionary; onClose: () => void; onTermClick: (id: string) => void; currentLang: string }) {
  // The parent renders this with key={termId}, so state resets for each new term.
  const [targetLang, setTargetLang] = useState(currentLang === "en" ? "uz" : "en");
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState<"current" | "target" | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const entry = dictionary[termId];
  if (!entry) return null;

  const images = entry.images || [];
  const availableLangs = ["en", "uz", "ru"];

  const speak = (lang: string, type: "current" | "target") => {
    const wordToSpeak = entry.word[lang];
    if (!wordToSpeak || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(wordToSpeak);
    utterance.lang = lang === "uz" ? "uz-UZ" : lang === "ru" ? "ru-RU" : "en-US";
    utterance.onstart = () => setIsSpeaking(type);
    utterance.onend = () => setIsSpeaking(null);
    utterance.onerror = () => setIsSpeaking(null);
    speechSynthesis.speak(utterance);
  };

  const nextImage = (e: React.MouseEvent) => { e.stopPropagation(); if (images.length > 1) setCurrentImageIndex((p) => (p + 1) % images.length); };
  const prevImage = (e: React.MouseEvent) => { e.stopPropagation(); if (images.length > 1) setCurrentImageIndex((p) => (p - 1 + images.length) % images.length); };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 sm:p-6 lg:p-8" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
        <div className="bg-surface-container-lowest rounded-[32px] shadow-2xl overflow-hidden relative flex flex-col w-full max-w-[1024px] max-h-[95vh]" onClick={(e) => e.stopPropagation()}>
          <button onClick={onClose} className="absolute top-6 right-6 z-30 w-10 h-10 flex items-center justify-center rounded-full bg-surface-container-high text-on-surface hover:bg-error hover:text-white transition-colors shadow-sm">
            <X size={20} />
          </button>
          <div className="flex flex-col md:flex-row flex-1 min-h-0 overflow-y-auto">
            <div className="flex-1 flex flex-col p-8 md:pr-10 border-b md:border-b-0 md:border-r border-border relative">
              <div className="mb-4">
                <span className="bg-primary-100 text-primary-800 px-3 py-1.5 rounded-lg text-xs font-extrabold uppercase tracking-widest inline-flex items-center gap-1.5">{currentLang} • Original</span>
              </div>
              <h3 className="text-4xl font-extrabold text-on-surface leading-tight mb-4">{entry.word[currentLang] || "—"}</h3>
              <button onClick={() => speak(currentLang, "current")} disabled={isSpeaking !== null} className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold w-fit mb-8 transition-all active:scale-95 ${isSpeaking === "current" ? "bg-primary-200 text-primary-800 animate-pulse" : "bg-surface-container text-on-surface hover:bg-surface-container-highest"}`}>
                <Volume2 size={18} /> {isSpeaking === "current" ? "Speaking..." : "Listen"}
              </button>
              <div className="space-y-6">
                {entry.definition?.[currentLang] && (
                  <div>
                    <h4 className="text-[12px] font-bold text-primary-600 uppercase tracking-widest mb-2">Definition</h4>
                    <p className="text-base text-on-surface leading-relaxed">{entry.definition[currentLang]}</p>
                  </div>
                )}
                {entry.examples?.[currentLang]?.length > 0 && (
                  <div>
                    <h4 className="text-[12px] font-bold text-primary-600 uppercase tracking-widest mb-2">Examples</h4>
                    <div className="space-y-3">{entry.examples[currentLang].map((ex: string, i: number) => (<div key={i} className="text-base text-on-surface-variant border-l-2 border-primary-200 pl-4 py-1">{ex}</div>))}</div>
                  </div>
                )}
                {entry.relatedConcepts?.length > 0 && (
                  <div className="pt-4 border-t border-border/50">
                    <h4 className="text-[12px] font-bold text-primary-600 uppercase tracking-widest mb-3">Related</h4>
                    <div className="flex flex-wrap gap-2">{entry.relatedConcepts.map((id: string) => (<button key={id} onClick={() => onTermClick(id)} className="bg-surface-container-high text-on-surface-variant px-4 py-1.5 rounded-full text-sm font-medium hover:bg-primary-100 hover:text-primary-800 transition">{dictionary[id]?.word[currentLang] || id}</button>))}</div>
                  </div>
                )}
              </div>
            </div>
            <div className="flex-1 flex flex-col p-8 md:pl-10 relative bg-surface-container-lowest/50">
              <div className="mb-4 pr-12">
                <div className="relative inline-flex items-center bg-surface-container-high border border-border rounded-xl px-1 py-1 hover:border-primary-300 transition-colors">
                  <div className="pl-2 pr-1 text-on-surface-variant pointer-events-none"><Languages size={16} /></div>
                  <select value={targetLang} onChange={(e) => setTargetLang(e.target.value)} className="bg-transparent text-sm font-extrabold text-on-surface uppercase tracking-wider outline-none cursor-pointer py-1 pr-4 pl-1 appearance-none">
                    {availableLangs.filter(l => l !== currentLang).map(l => (<option key={l} value={l}>{l} • Translation</option>))}
                  </select>
                </div>
              </div>
              <h3 className="text-4xl font-extrabold text-on-surface leading-tight mb-4">{entry.word[targetLang] || "—"}</h3>
              <button onClick={() => speak(targetLang, "target")} disabled={isSpeaking !== null} className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold w-fit mb-8 transition-all active:scale-95 ${isSpeaking === "target" ? "bg-primary-200 text-primary-800 animate-pulse" : "bg-surface-container text-on-surface hover:bg-surface-container-highest"}`}>
                <Volume2 size={18} /> {isSpeaking === "target" ? "Speaking..." : "Listen"}
              </button>
              <div className="space-y-6">
                {entry.definition?.[targetLang] && (
                  <div>
                    <h4 className="text-[12px] font-bold text-primary-600 uppercase tracking-widest mb-2">Definition</h4>
                    <p className="text-base text-on-surface leading-relaxed">{entry.definition[targetLang]}</p>
                  </div>
                )}
                {entry.examples?.[targetLang]?.length > 0 && (
                  <div>
                    <h4 className="text-[12px] font-bold text-primary-600 uppercase tracking-widest mb-2">Examples</h4>
                    <div className="space-y-3">{entry.examples[targetLang].map((ex: string, i: number) => (<div key={i} className="text-base text-on-surface-variant border-l-2 border-primary-200 pl-4 py-1">{ex}</div>))}</div>
                  </div>
                )}
              </div>
            </div>
          </div>
          {images.length > 0 && (
            <div className="w-full bg-surface-container-low border-t border-border p-6 flex flex-col items-center shrink-0 max-h-[350px]">
              <div className="relative h-[250px] w-full flex items-center justify-center group cursor-pointer" onClick={() => setIsFullscreen(true)}>
                <img src={images[currentImageIndex]} alt={entry.word[currentLang]} className="max-w-full max-h-full object-contain rounded-xl shadow-md transition-transform duration-500 group-hover:scale-[1.01]" />
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/5 rounded-xl transition-colors duration-300 flex items-center justify-center">
                  <div className="bg-black/70 text-white p-3 rounded-full opacity-0 group-hover:opacity-100 transition-all duration-300 transform scale-90 group-hover:scale-100 shadow-lg flex items-center gap-2">
                    <Maximize2 size={18} /> <span className="text-sm font-medium pr-1">Click to expand</span>
                  </div>
                </div>
                {images.length > 1 && (
                  <>
                    <button onClick={prevImage} className="absolute left-4 top-1/2 -translate-y-1/2 bg-surface-container-lowest/90 rounded-full p-2.5 shadow-md hover:bg-surface-container-lowest text-on-surface transition-all opacity-0 group-hover:opacity-100"><ChevronLeft size={20} /></button>
                    <button onClick={nextImage} className="absolute right-4 top-1/2 -translate-y-1/2 bg-surface-container-lowest/90 rounded-full p-2.5 shadow-md hover:bg-surface-container-lowest text-on-surface transition-all opacity-0 group-hover:opacity-100"><ChevronRight size={20} /></button>
                  </>
                )}
              </div>
              {images.length > 1 && (
                <div className="flex gap-2 justify-center mt-4">
                  {images.map((_, idx) => (<button key={idx} onClick={(e) => { e.stopPropagation(); setCurrentImageIndex(idx); }} className={`h-2.5 rounded-full transition-all duration-300 ${idx === currentImageIndex ? "w-8 bg-primary-600" : "w-2.5 bg-surface-container-highest hover:bg-primary-300"}`} />))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      {isFullscreen && (
        <div className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-md flex items-center justify-center p-4 sm:p-8" onClick={() => setIsFullscreen(false)}>
          <button onClick={() => setIsFullscreen(false)} className="absolute top-6 right-6 z-10 w-12 h-12 flex items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/25 transition-colors"><X size={28} /></button>
          <img src={images[currentImageIndex]} alt="Fullscreen view" className="max-w-[90vw] max-h-[90vh] object-contain rounded-lg shadow-2xl" onClick={(e) => e.stopPropagation()} />
          {images.length > 1 && (
            <>
              <button onClick={(e) => { e.stopPropagation(); prevImage(e); }} className="absolute left-4 sm:left-10 top-1/2 -translate-y-1/2 bg-white/10 text-white rounded-full p-4 hover:bg-white/25 transition-colors"><ChevronLeft size={32} /></button>
              <button onClick={(e) => { e.stopPropagation(); nextImage(e); }} className="absolute right-4 sm:right-10 top-1/2 -translate-y-1/2 bg-white/10 text-white rounded-full p-4 hover:bg-white/25 transition-colors"><ChevronRight size={32} /></button>
            </>
          )}
        </div>
      )}
    </>
  );
}

// ---------- Dictionary List Modal ----------
function DictionaryListModal({ dictionary, onClose, onTermClick }: { dictionary: Dictionary; onClose: () => void; onTermClick: (id: string) => void }) {
  const [search, setSearch] = useState("");
  const entries = Object.values(dictionary).filter((entry) => Object.values(entry.word).join(" ").toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm sm:p-6" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl bg-surface-container-lowest shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="shrink-0 border-b border-border p-6 pb-4">
          <div className="mb-5 flex items-center justify-between">
            <h3 className="flex items-center gap-3 text-2xl font-bold text-on-surface">
              <span className="rounded-2xl bg-primary-50 p-2.5 text-primary-700"><BookA size={22} /></span>
              Dictionary
            </h3>
            <button onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant transition hover:text-on-surface"><X size={20} /></button>
          </div>
          <div className="relative">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-on-surface-variant" />
            <input type="text" autoFocus placeholder="Search for terms..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-full rounded-2xl border border-border bg-surface py-3 pl-11 pr-10 text-base text-on-surface outline-none transition placeholder:text-on-surface-variant focus:border-primary-600 focus:ring-4 focus:ring-primary-500/15" />
            {search && <button onClick={() => setSearch("")} aria-label="Clear search" className="absolute right-4 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-on-surface"><X size={16} /></button>}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto bg-surface p-6">
          {entries.length === 0 ? (
            <div className="py-16 text-center">
              <p className="mb-1 text-lg font-semibold text-on-surface">No terms found</p>
              <p className="text-sm text-on-surface-variant">Try another math keyword.</p>
            </div>
          ) : (
            <div className="grid gap-3">
              {entries.map((entry) => (
                <button key={entry.id} onClick={() => onTermClick(entry.id)} className="group flex w-full items-start gap-4 rounded-2xl border border-border bg-surface-container-lowest p-4 text-left transition hover:border-primary-300">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-container-high">
                    {entry.images?.[0] ? <img src={entry.images[0]} alt="" className="h-full w-full object-cover" /> : <ImageIcon size={22} className="text-on-surface-variant" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex items-start justify-between gap-4">
                      <span className="truncate text-[1.05rem] font-bold text-on-surface group-hover:text-primary-700">{entry.word.en || entry.word.uz || entry.word.ru}</span>
                      <div className="flex shrink-0 gap-1 pt-0.5">
                        {["en", "uz", "ru"].map((code) => entry.word[code] && <span key={code} className="rounded bg-primary-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-700">{code}</span>)}
                      </div>
                    </div>
                    <p className="line-clamp-2 text-sm leading-relaxed text-on-surface-variant">{entry.definition?.en || entry.definition?.uz || "No description provided."}</p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------- Table of contents ----------
interface ContentsEntry { id: string; index: number; title: string; icon: React.ReactNode }

const blockId = (block: Block, idx: number) => (block.id ? String(block.id) : `block-${idx}`);

function getContents(blocks: Block[], lang: string): ContentsEntry[] {
  const icon = "h-3.5 w-3.5";
  return blocks.flatMap((b, index) => {
    const id = blockId(b, index);
    switch (b.type) {
      case "learning_target": return [{ id, index, title: "Learning target", icon: <Target className={icon} /> }];
      case "vocabulary_box": return [{ id, index, title: pickLang(b.title, lang) || "Vocabulary", icon: <BookA className={icon} /> }];
      case "explore_it": return [{ id, index, title: pickLang(b.header?.title, lang) || "Explore it", icon: <Search className={icon} /> }];
      case "lesson_concept": return [{ id, index, title: pickLang(b.title, lang) || "Concept", icon: <BookOpen className={icon} /> }];
      default: return [];
    }
  });
}

function ContentsList({ entries, activeIndex, onNavigate }: { entries: ContentsEntry[]; activeIndex: number; onNavigate?: () => void }) {
  // The current entry is the last one that starts at or before the block being read.
  const current = [...entries].reverse().find((e) => e.index <= activeIndex)?.id;
  return (
    <ul className="space-y-0.5">
      {entries.map((entry) => {
        const isActive = entry.id === current;
        return (
          <li key={entry.id}>
            <button
              onClick={() => { document.getElementById(entry.id)?.scrollIntoView({ behavior: "smooth", block: "start" }); onNavigate?.(); }}
              className={`flex w-full items-start gap-2 rounded-md border-l-2 px-2.5 py-1.5 text-left text-sm transition ${isActive ? "border-primary-600 bg-primary-50 font-semibold text-on-surface" : "border-transparent text-on-surface-variant hover:text-on-surface"}`}
            >
              <span className="mt-0.5 shrink-0">{entry.icon}</span>
              <span>{entry.title}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

// ---------- Header controls ----------
const LANGS = [{ code: "en", label: "EN" }, { code: "uz", label: "UZ" }, { code: "ru", label: "RU" }];

// Page scale steps (root font size in px). 16px = 100%. Everything is sized in rem, so the whole page scales.
const TEXT_SIZES = [14, 15, 16, 17, 18, 20, 22];
const DEFAULT_TEXT_SIZE = 16;

// No display class here, so callers can choose "inline-flex" or "hidden sm:inline-flex".
const GHOST_BUTTON = "h-8 w-8 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition hover:bg-surface-container-high hover:text-on-surface disabled:pointer-events-none disabled:opacity-35";

function LanguageSwitch({ value, onChange, label }: { value: string; onChange: (code: string) => void; label: string }) {
  return (
    <div role="group" aria-label={label} title={label} className="flex shrink-0 items-center rounded-full bg-surface-container p-0.5">
      {LANGS.map((l) => (
        <button key={l.code} onClick={() => onChange(l.code)} aria-pressed={value === l.code} className={`rounded-full px-2 py-1 text-xs font-semibold transition sm:px-2.5 ${value === l.code ? "bg-surface-container-lowest text-on-surface shadow-sm" : "text-on-surface-variant hover:text-on-surface"}`}>{l.label}</button>
      ))}
    </div>
  );
}

function TextSizeControl({ size, onChange }: { size: number; onChange: (size: number) => void }) {
  const i = TEXT_SIZES.indexOf(size);
  return (
    <div role="group" aria-label="Text size" className="flex shrink-0 items-center">
      <button onClick={() => onChange(TEXT_SIZES[i - 1])} disabled={i <= 0} title="Smaller text" aria-label="Smaller text" className={`${GHOST_BUTTON} inline-flex`}><Minus className="h-4 w-4" /></button>
      <button onClick={() => onChange(DEFAULT_TEXT_SIZE)} title="Reset text size" aria-label={`Text size ${Math.round((size / DEFAULT_TEXT_SIZE) * 100)}%, reset`} className="w-11 rounded-md py-1 text-center text-xs font-semibold tabular-nums text-on-surface-variant transition hover:text-on-surface">
        {Math.round((size / DEFAULT_TEXT_SIZE) * 100)}%
      </button>
      <button onClick={() => onChange(TEXT_SIZES[i + 1])} disabled={i >= TEXT_SIZES.length - 1} title="Larger text" aria-label="Larger text" className={`${GHOST_BUTTON} inline-flex`}><Plus className="h-4 w-4" /></button>
    </div>
  );
}

// A row in the "more" menu: icon, label, and an on/off switch.
function MenuToggle({ icon, label, checked, onChange }: { icon: React.ReactNode; label: string; checked: boolean; onChange: () => void }) {
  return (
    <button role="menuitemcheckbox" aria-checked={checked} onClick={onChange} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-on-surface transition hover:bg-surface-container">
      <span className="text-on-surface-variant">{icon}</span>
      <span className="flex-1">{label}</span>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${checked ? "bg-primary-700" : "bg-surface-container-highest"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${checked ? "left-[1.125rem]" : "left-0.5"}`} />
      </span>
    </button>
  );
}

function MenuAction({ icon, label, onClick, className = "" }: { icon: React.ReactNode; label: string; onClick: () => void; className?: string }) {
  return (
    <button role="menuitem" onClick={onClick} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-on-surface transition hover:bg-surface-container ${className}`}>
      <span className="text-on-surface-variant">{icon}</span>
      <span className="flex-1">{label}</span>
    </button>
  );
}

function readSetting(key: string) {
  if (typeof window === "undefined") return null;
  try { return localStorage.getItem(key); } catch { return null; } // storage can be blocked (private mode)
}

function saveSetting(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* not saved, still works for this visit */ }
}

function getInitialDarkMode() {
  const saved = readSetting("theme");
  if (saved) return saved === "dark";
  return typeof window !== "undefined" && (window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false);
}

function getInitialTextSize() {
  const saved = Number(readSetting("textSize"));
  return TEXT_SIZES.includes(saved) ? saved : DEFAULT_TEXT_SIZE;
}

// ---------- Main App ----------
export default function InteractiveBook() {
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [dictionary, setDictionary] = useState<Dictionary>({});
  const [selectedTermId, setSelectedTermId] = useState<string | null>(null);
  const [showDictionaryList, setShowDictionaryList] = useState(false);
  const [showContents, setShowContents] = useState(false);
  const [darkMode, setDarkMode] = useState(getInitialDarkMode);
  const [dualMode, setDualMode] = useState(false);
  const [leftLang, setLeftLang] = useState("en");
  const [rightLang, setRightLang] = useState("uz");
  const [scrollProgress, setScrollProgress] = useState(0);
  const [focusMode, setFocusMode] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [globalCollapsed, setGlobalCollapsed] = useState(false);
  const [textSize, setTextSize] = useState(getInitialTextSize);
  const [menuOpen, setMenuOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    fetch("/data/9.1.json").then((r) => r.json()).then(setLesson);
    fetch("/data/dictionary.json").then((r) => r.json()).then(setDictionary);
  }, []);

  useEffect(() => { document.documentElement.classList.toggle("dark", darkMode); }, [darkMode]);

  const toggleDarkMode = () => {
    setDarkMode(!darkMode);
    saveSetting("theme", darkMode ? "light" : "dark");
  };

  // Scale the whole page by changing the root font size; restore it when leaving the page.
  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = `${textSize}px`;
    return () => { root.style.fontSize = ""; };
  }, [textSize]);

  const changeTextSize = (size: number) => {
    setTextSize(size);
    saveSetting("textSize", String(size));
  };

  // Close the "more" menu with the Escape key.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  useEffect(() => {
    const handleScroll = () => {
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      setScrollProgress(docHeight > 0 ? Math.min(window.scrollY / docHeight, 1) : 0);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Track which block is being read (the one crossing the upper part of the screen).
  useEffect(() => {
    if (!lesson) return;
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) setActiveIndex(Number((e.target as HTMLElement).dataset.index)); }),
      { rootMargin: "-20% 0px -70% 0px" }
    );
    mainRef.current?.querySelectorAll("[data-index]").forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [lesson, dualMode]);

  if (!lesson) return (
    <div className="ebook flex min-h-screen flex-col items-center justify-center bg-surface">
      <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary-500 border-t-transparent" />
      <p className="mt-4 text-lg text-on-surface-variant">Loading…</p>
    </div>
  );

  const title = pickLang(lesson.title, leftLang);
  const contents = getContents(lesson.blocks, leftLang);
  const showSidebar = !dualMode && !focusMode;
  const containerWidth = dualMode ? "max-w-[100rem]" : focusMode ? "max-w-3xl" : "max-w-7xl";

  return (
    <div className="ebook min-h-screen bg-surface text-on-surface transition-colors">
      <header className={`sticky top-0 z-40 border-b bg-surface/95 backdrop-blur-xl transition-colors ${scrollProgress > 0 ? "border-border" : "border-transparent"}`}>
        <div className={`mx-auto flex h-14 items-center gap-2 px-3 sm:gap-3 sm:px-6 ${containerWidth}`}>
          {!dualMode && !focusMode && <button onClick={() => setShowContents(true)} title="Contents" aria-label="Contents" className={`${GHOST_BUTTON} inline-flex lg:hidden`}><List className="h-[1.125rem] w-[1.125rem]" /></button>}
          <p className="min-w-0 flex-1 truncate text-sm">
            <span className="font-semibold text-on-surface-variant">{lesson.id}</span>
            <span className="hidden text-on-surface sm:inline"><span className="mx-2 text-outline-variant">/</span><span className="font-semibold">{title}</span></span>
          </p>

          <LanguageSwitch value={leftLang} onChange={setLeftLang} label="Reading language" />
          <span className="hidden h-5 w-px bg-border sm:block" />
          <TextSizeControl size={textSize} onChange={changeTextSize} />
          <span className="hidden h-5 w-px bg-border sm:block" />
          <button onClick={() => setShowDictionaryList(true)} title="Dictionary" aria-label="Dictionary" className={`${GHOST_BUTTON} hidden sm:inline-flex`}><BookA className="h-[1.125rem] w-[1.125rem]" /></button>
          <button onClick={toggleDarkMode} title={darkMode ? "Light mode" : "Dark mode"} aria-label={darkMode ? "Light mode" : "Dark mode"} className={`${GHOST_BUTTON} hidden sm:inline-flex`}>{darkMode ? <Sun className="h-[1.125rem] w-[1.125rem]" /> : <Moon className="h-[1.125rem] w-[1.125rem]" />}</button>

          <div className="relative">
            <button onClick={() => setMenuOpen(!menuOpen)} title="More options" aria-label="More options" aria-haspopup="menu" aria-expanded={menuOpen} className={`${GHOST_BUTTON} inline-flex ${menuOpen ? "bg-surface-container-high text-on-surface" : ""}`}><MoreHorizontal className="h-[1.125rem] w-[1.125rem]" /></button>
            {menuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMenuOpen(false)} />
                <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-72 rounded-2xl border border-border bg-surface-container-lowest p-1.5 shadow-xl">
                  <MenuToggle icon={<Columns className="h-4 w-4" />} label="Compare two languages" checked={dualMode} onChange={() => setDualMode(!dualMode)} />
                  {dualMode && (
                    <div className="flex items-center justify-between gap-3 px-3 pb-2 pt-1 text-sm text-on-surface-variant">
                      <span className="pl-7">Compare with</span>
                      <LanguageSwitch value={rightLang} onChange={setRightLang} label="Compare with" />
                    </div>
                  )}
                  <MenuToggle icon={<Eye className="h-4 w-4" />} label="Focus mode" checked={focusMode} onChange={() => setFocusMode(!focusMode)} />
                  <MenuToggle icon={<Minimize2 className="h-4 w-4" />} label="Collapse all sections" checked={globalCollapsed} onChange={() => setGlobalCollapsed(!globalCollapsed)} />
                  <div className="sm:hidden">
                    <div className="my-1.5 h-px bg-border" />
                    <MenuAction icon={<BookA className="h-4 w-4" />} label="Dictionary" onClick={() => { setShowDictionaryList(true); setMenuOpen(false); }} />
                    <MenuToggle icon={<Moon className="h-4 w-4" />} label="Dark mode" checked={darkMode} onChange={toggleDarkMode} />
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
        {/* Reading progress: a thin line along the bottom edge of the bar */}
        <div className="absolute inset-x-0 -bottom-px h-0.5 bg-primary-500 transition-[width] duration-100" style={{ width: `${scrollProgress * 100}%` }} />
      </header>

      <div className={`mx-auto flex gap-10 px-4 sm:px-6 ${containerWidth}`}>
        {showSidebar && (
          <aside className="hidden w-60 shrink-0 lg:block">
            <nav className="sticky top-16 max-h-[calc(100vh-4rem)] overflow-y-auto py-10 pr-2">
              <p className="mb-3 px-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-on-surface-variant">Contents</p>
              <ContentsList entries={contents} activeIndex={activeIndex} />
            </nav>
          </aside>
        )}

        <main ref={mainRef} className="min-w-0 flex-1 space-y-16 py-10 sm:py-12">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.14em] text-on-surface-variant">Lesson {lesson.id}</p>
            <h1 className="mt-2 text-4xl font-bold leading-tight text-on-surface sm:text-5xl">{title}</h1>
          </div>

          {lesson.blocks.map((block, idx) =>
            dualMode ? (
              <div key={idx} id={blockId(block, idx)} data-index={idx} className="grid scroll-mt-24 grid-cols-1 gap-8 xl:grid-cols-2">
                <BlockRenderer block={block} dictionary={dictionary} onTermClick={setSelectedTermId} lang={leftLang} compact globalCollapsed={globalCollapsed} />
                <div className="xl:border-l xl:border-border xl:pl-8"><BlockRenderer block={block} dictionary={dictionary} onTermClick={setSelectedTermId} lang={rightLang} compact globalCollapsed={globalCollapsed} /></div>
              </div>
            ) : (
              <div key={idx} id={blockId(block, idx)} data-index={idx} className="scroll-mt-24">
                <BlockRenderer block={block} dictionary={dictionary} onTermClick={setSelectedTermId} lang={leftLang} globalCollapsed={globalCollapsed} />
              </div>
            )
          )}
        </main>
      </div>

      {scrollProgress > 0.03 && (
        <button onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} title="Back to top" aria-label="Back to top" className="fixed bottom-5 right-5 z-40 rounded-full bg-primary-700 p-3 text-on-primary shadow-lg transition hover:opacity-90">
          <ArrowUp className="h-5 w-5" />
        </button>
      )}

      {showContents && (
        <div className="fixed inset-0 z-50 bg-black/40 lg:hidden" onClick={() => setShowContents(false)}>
          <nav className="h-full w-72 max-w-[85vw] overflow-y-auto bg-surface-container-lowest p-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between px-2.5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-on-surface-variant">Contents</p>
              <button onClick={() => setShowContents(false)} aria-label="Close contents" className="rounded-full p-1 text-on-surface-variant hover:bg-surface-container-high"><X className="h-5 w-5" /></button>
            </div>
            <ContentsList entries={contents} activeIndex={activeIndex} onNavigate={() => setShowContents(false)} />
          </nav>
        </div>
      )}

      {selectedTermId && dictionary[selectedTermId] && <DictionaryModal key={selectedTermId} termId={selectedTermId} dictionary={dictionary} onClose={() => setSelectedTermId(null)} onTermClick={setSelectedTermId} currentLang={leftLang} />}
      {showDictionaryList && <DictionaryListModal dictionary={dictionary} onClose={() => setShowDictionaryList(false)} onTermClick={(id) => { setSelectedTermId(id); setShowDictionaryList(false); }} />}
    </div>
  );
}
