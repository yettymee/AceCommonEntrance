import React, { useState, useEffect, useMemo } from 'react';
import { SubjectId, UserProgress } from './types';
import { PAST_QUESTIONS, SUBJECTS } from './data/pastQuestions';
import { Navbar } from './components/Navbar';
import { HeroBanner } from './components/HeroBanner';
import { SubjectFilter } from './components/SubjectFilter';
import { QuestionCard } from './components/QuestionCard';
import { Scratchpad } from './components/Scratchpad';
import { CustomQuestionSolverModal } from './components/CustomQuestionSolverModal';
import { MockExamView } from './components/MockExamView';
import { ProgressStats } from './components/ProgressStats';
import { BookOpen, BookmarkCheck, Sparkles, HelpCircle, GraduationCap, Lock, CheckCircle2, RotateCcw, Award } from 'lucide-react';
import { stripQuestionFormatting } from './utils/formatText';
import confetti from 'canvas-confetti';

const STORAGE_KEY = 'ace_common_entrance_progress_v1';

const defaultProgress: UserProgress = {
  solvedQuestionIds: [],
  correctQuestionIds: [],
  bookmarkedQuestionIds: [],
  subjectStats: {
    mathematics: { attempted: 0, correct: 0 },
    english: { attempted: 0, correct: 0 },
    quantitative: { attempted: 0, correct: 0 },
    verbal: { attempted: 0, correct: 0 },
    science: { attempted: 0, correct: 0 },
    'social-studies': { attempted: 0, correct: 0 },
    vocational: { attempted: 0, correct: 0 },
  },
  streakDays: 1,
  lastActiveDate: new Date().toISOString().slice(0, 10),
};

export default function App() {
  const [activeTab, setActiveTab] = useState<'browse' | 'mock-exam' | 'bookmarks' | 'stats'>('browse');
  const [selectedSubject, setSelectedSubject] = useState<SubjectId | 'all'>('all');
  const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals
  const [isScratchpadOpen, setIsScratchpadOpen] = useState(false);
  const [scratchpadTitle, setScratchpadTitle] = useState('Rough Work Scratchpad');
  const [isCustomSolverOpen, setIsCustomSolverOpen] = useState(false);

  // Subject Round Practice State (prevents peeping before finishing each subject)
  const [roundAnswers, setRoundAnswers] = useState<Record<string, 'A' | 'B' | 'C' | 'D' | 'E'>>({});
  const [submittedRounds, setSubmittedRounds] = useState<Record<string, boolean>>({});

  // User Progress
  const [progress, setProgress] = useState<UserProgress>(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) return JSON.parse(stored);
    } catch (e) {
      console.warn('Failed to load progress from localStorage');
    }
    return defaultProgress;
  });

  // Save to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch (e) {
      console.warn('Failed to save progress to localStorage');
    }
  }, [progress]);

  // Update streak on day change
  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10);
    if (progress.lastActiveDate !== today) {
      const last = new Date(progress.lastActiveDate);
      const now = new Date(today);
      const diffTime = Math.abs(now.getTime() - last.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

      setProgress((prev) => ({
        ...prev,
        lastActiveDate: today,
        streakDays: diffDays === 1 ? prev.streakDays + 1 : 1,
      }));
    }
  }, []);

  const handleToggleBookmark = (questionId: string) => {
    setProgress((prev) => {
      const exists = prev.bookmarkedQuestionIds.includes(questionId);
      const updated = exists
        ? prev.bookmarkedQuestionIds.filter((id) => id !== questionId)
        : [...prev.bookmarkedQuestionIds, questionId];
      return { ...prev, bookmarkedQuestionIds: updated };
    });
  };

  const handleRecordAnswer = (questionId: string, subjectId: SubjectId, isCorrect: boolean) => {
    setProgress((prev) => {
      const isNewSolved = !prev.solvedQuestionIds.includes(questionId);
      const isNewCorrect = isCorrect && !prev.correctQuestionIds.includes(questionId);

      const subCurrent = prev.subjectStats[subjectId] || { attempted: 0, correct: 0 };
      const updatedSub = {
        attempted: isNewSolved ? subCurrent.attempted + 1 : subCurrent.attempted,
        correct: isNewCorrect ? subCurrent.correct + 1 : subCurrent.correct,
      };

      return {
        ...prev,
        solvedQuestionIds: isNewSolved ? [...prev.solvedQuestionIds, questionId] : prev.solvedQuestionIds,
        correctQuestionIds: isNewCorrect ? [...prev.correctQuestionIds, questionId] : prev.correctQuestionIds,
        subjectStats: {
          ...prev.subjectStats,
          [subjectId]: updatedSub,
        },
      };
    });
  };

  const handleResetProgress = () => {
    setProgress(defaultProgress);
  };

  const openScratchpadWithCustomTitle = (title: string) => {
    setScratchpadTitle(title);
    setIsScratchpadOpen(true);
  };

  // Available exam years in the question dataset
  const availableYears = useMemo(() => {
    const years = Array.from(new Set(PAST_QUESTIONS.map((q) => q.year))).sort((a, b) => b - a);
    return years;
  }, []);

  // Filtered questions
  const filteredQuestions = useMemo(() => {
    return PAST_QUESTIONS.filter((q) => {
      // Subject filter
      if (selectedSubject !== 'all' && q.subjectId !== selectedSubject) {
        return false;
      }
      // Year filter
      if (selectedYear !== 'all' && q.year !== selectedYear) {
        return false;
      }
      // Search query (matches topic, questionText, or passageText)
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const inQuestion = stripQuestionFormatting(q.questionText).toLowerCase().includes(query);
        const inTopic = q.topic.toLowerCase().includes(query);
        const inPassage = q.passageText ? q.passageText.toLowerCase().includes(query) : false;
        if (!inQuestion && !inTopic && !inPassage) return false;
      }
      return true;
    });
  }, [selectedSubject, selectedYear, searchQuery]);

  // Bookmarked questions list
  const bookmarkedQuestions = useMemo(() => {
    return PAST_QUESTIONS.filter((q) => progress.bookmarkedQuestionIds.includes(q.id));
  }, [progress.bookmarkedQuestionIds]);

  // Group filtered questions by subject so students finish each subject round before unlocking solutions
  const groupedSubjectRounds = useMemo(() => {
    return SUBJECTS.map((subject) => ({
      subject,
      questions: filteredQuestions.filter((q) => q.subjectId === subject.id),
    })).filter((group) => group.questions.length > 0);
  }, [filteredQuestions]);

  const getRoundKey = (subjectId: SubjectId) =>
    `${subjectId}::${selectedYear}::${searchQuery.trim().toLowerCase()}`;

  const handleSelectRoundAnswer = (questionId: string, letter: 'A' | 'B' | 'C' | 'D' | 'E') => {
    setRoundAnswers((prev) => ({
      ...prev,
      [questionId]: letter,
    }));
  };

  const handleSubmitSubjectRound = (subjectId: SubjectId, questions: typeof PAST_QUESTIONS) => {
    const roundKey = getRoundKey(subjectId);
    let correctCount = 0;

    questions.forEach((q) => {
      const chosen = roundAnswers[q.id];
      const isCorrect = chosen === q.correctAnswer;
      if (isCorrect) correctCount++;
      handleRecordAnswer(q.id, q.subjectId, isCorrect);
    });

    setSubmittedRounds((prev) => ({
      ...prev,
      [roundKey]: true,
    }));

    const pct = questions.length > 0 ? (correctCount / questions.length) * 100 : 0;
    if (pct >= 70) {
      try {
        confetti({
          particleCount: 60,
          spread: 65,
          origin: { y: 0.7 },
          colors: ['#4f46e5', '#f59e0b', '#10b981'],
        });
      } catch (e) {}
    }
  };

  const handleResetSubjectRound = (subjectId: SubjectId, questions: typeof PAST_QUESTIONS) => {
    const roundKey = getRoundKey(subjectId);
    setSubmittedRounds((prev) => ({
      ...prev,
      [roundKey]: false,
    }));
    setRoundAnswers((prev) => {
      const next = { ...prev };
      questions.forEach((q) => {
        delete next[q.id];
      });
      return next;
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col text-slate-900">
      {/* Top Navigation Bar with strict Top Bar Contract */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenCustomSolver={() => setIsCustomSolverOpen(true)}
        onOpenScratchpad={() => openScratchpadWithCustomTitle('Rough Work Scratchpad')}
        bookmarkedCount={progress.bookmarkedQuestionIds.length}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* TAB 1: BROWSE PAST QUESTIONS */}
        {activeTab === 'browse' && (
          <div className="space-y-6">
            {/* Hero Banner */}
            <HeroBanner
              onStartPracticing={() => {
                const el = document.getElementById('questions-section');
                el?.scrollIntoView({ behavior: 'smooth' });
              }}
              onStartMockExam={() => setActiveTab('mock-exam')}
              onOpenCustomSolver={() => setIsCustomSolverOpen(true)}
            />

            {/* Filter controls */}
            <div id="questions-section">
              <SubjectFilter
                selectedSubject={selectedSubject}
                onSelectSubject={setSelectedSubject}
                selectedYear={selectedYear}
                onSelectYear={setSelectedYear}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                availableYears={availableYears}
                totalQuestionsCount={filteredQuestions.length}
              />
            </div>

            {/* Questions list grouped into Subject Rounds */}
            {groupedSubjectRounds.length > 0 ? (
              <div className="space-y-10">
                {groupedSubjectRounds.map(({ subject, questions }) => {
                  const roundKey = getRoundKey(subject.id);
                  const isSubmitted = !!submittedRounds[roundKey];
                  const answeredCount = questions.filter((q) => !!roundAnswers[q.id]).length;
                  const totalCount = questions.length;
                  const allAnswered = answeredCount === totalCount;
                  const correctCount = questions.filter((q) => roundAnswers[q.id] === q.correctAnswer).length;
                  const scorePct = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

                  return (
                    <section key={subject.id} className="space-y-4">
                      {/* Subject Round Status Header */}
                      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2.5">
                            <h2 className="text-lg sm:text-xl font-bold text-slate-900 font-display">
                              {subject.name}
                            </h2>
                            <span className="text-xs font-mono font-semibold text-slate-600 tabular-nums">
                              {answeredCount}/{totalCount} answered
                            </span>
                          </div>
                          {!isSubmitted ? (
                            <p className="text-xs text-slate-500 flex items-center gap-1.5">
                              <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              <span>
                                Solutions stay locked while you solve so you can reason independently. Finish all {totalCount} {totalCount === 1 ? 'question' : 'questions'} to unlock step-by-step answers.
                              </span>
                            </p>
                          ) : (
                            <p className="text-xs text-emerald-700 font-medium flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                              <span>
                                Completed! Score: <strong className="font-mono">{correctCount}/{totalCount} ({scorePct}%)</strong> — all step-by-step solutions are now unlocked below.
                              </span>
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {!isSubmitted ? (
                            <button
                              onClick={() => handleSubmitSubjectRound(subject.id, questions)}
                              disabled={!allAnswered}
                              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                                allAnswered
                                  ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm active:scale-95'
                                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                              }`}
                            >
                              {allAnswered
                                ? 'Finish & Unlock Solutions'
                                : `Answer ${totalCount - answeredCount} more`}
                            </button>
                          ) : (
                            <button
                              onClick={() => handleResetSubjectRound(subject.id, questions)}
                              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Try {subject.shortName} Again</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Subject Questions */}
                      <div>
                        {questions.map((q) => (
                          <QuestionCard
                            key={`${q.id}-${roundKey}`}
                            question={q}
                            isBookmarked={progress.bookmarkedQuestionIds.includes(q.id)}
                            onToggleBookmark={handleToggleBookmark}
                            onRecordAnswer={handleRecordAnswer}
                            onOpenScratchpadWithTitle={openScratchpadWithCustomTitle}
                            roundMode={true}
                            selectedAnswer={roundAnswers[q.id] ?? null}
                            onSelectAnswer={(letter) => handleSelectRoundAnswer(q.id, letter)}
                            isRoundSubmitted={isSubmitted}
                          />
                        ))}
                      </div>

                      {/* Bottom Subject Round Completion Action */}
                      {!isSubmitted ? (
                        <div className="bg-slate-100/80 border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                          <div className="text-xs text-slate-600">
                            {allAnswered ? (
                              <span className="font-semibold text-indigo-800">
                                All {totalCount} {subject.name} questions answered! Ready to check your work and see step-by-step solutions?
                              </span>
                            ) : (
                              <span>
                                Complete all {totalCount} {subject.name} questions above ({answeredCount}/{totalCount} answered) to unlock the step-by-step solutions.
                              </span>
                            )}
                          </div>
                          <button
                            onClick={() => handleSubmitSubjectRound(subject.id, questions)}
                            disabled={!allAnswered}
                            className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 ${
                              allAnswered
                                ? 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm active:scale-95'
                                : 'bg-white border border-slate-200 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Finish {subject.shortName} & Reveal Solutions</span>
                          </button>
                        </div>
                      ) : (
                        <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                              <Award className="w-5 h-5" />
                            </div>
                            <div>
                              <div className="text-sm font-bold text-slate-900">
                                {subject.name} Complete · {correctCount}/{totalCount} Correct ({scorePct}%)
                              </div>
                              <div className="text-xs text-slate-600">
                                Review each step-by-step solution above, or ask Teacher Ayo if anything needs extra explanation.
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={() => handleResetSubjectRound(subject.id, questions)}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-emerald-900 bg-white border border-emerald-200 hover:bg-emerald-100/50 transition-colors whitespace-nowrap shrink-0"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Retake {subject.shortName}</span>
                          </button>
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            ) : (
              <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 space-y-3">
                <HelpCircle className="w-10 h-10 text-slate-400 mx-auto" />
                <h3 className="text-base font-bold text-slate-800">No past questions matched your filter</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Try clearing the search query or selecting "All Approved Subjects" to view the full question bank.
                </p>
                <button
                  onClick={() => {
                    setSelectedSubject('all');
                    setSelectedYear('all');
                    setSearchQuery('');
                  }}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold hover:bg-indigo-700"
                >
                  Reset All Filters
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: TIMED MOCK EXAM */}
        {activeTab === 'mock-exam' && (
          <MockExamView
            onOpenScratchpad={openScratchpadWithCustomTitle}
            onRecordAnswer={handleRecordAnswer}
          />
        )}

        {/* TAB 3: BOOKMARKED REVISION QUESTIONS */}
        {activeTab === 'bookmarks' && (
          <div className="max-w-4xl mx-auto space-y-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-2xl font-bold font-display text-slate-900">
                  Revision List ({bookmarkedQuestions.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Questions saved for further study, review, and extra drill practice
                </p>
              </div>
            </div>

            {bookmarkedQuestions.length > 0 ? (
              <div className="space-y-4">
                {bookmarkedQuestions.map((q) => (
                  <QuestionCard
                    key={q.id}
                    question={q}
                    isBookmarked={true}
                    onToggleBookmark={handleToggleBookmark}
                    onRecordAnswer={handleRecordAnswer}
                    onOpenScratchpadWithTitle={openScratchpadWithCustomTitle}
                  />
                ))}
              </div>
            ) : (
              <div className="p-12 text-center bg-white rounded-2xl border border-slate-200 space-y-3">
                <BookmarkCheck className="w-10 h-10 text-slate-400 mx-auto" />
                <h3 className="text-base font-bold text-slate-800">Your revision list is empty</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  While solving questions in the Past Questions Bank, click the bookmark icon to save tricky questions here.
                </p>
                <button
                  onClick={() => setActiveTab('browse')}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold hover:bg-indigo-700"
                >
                  Go to Past Questions Bank
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: MY PROGRESS & MASTERY */}
        {activeTab === 'stats' && (
          <ProgressStats
            progress={progress}
            onResetProgress={handleResetProgress}
            onSelectSubjectToDrill={(subId) => {
              setSelectedSubject(subId as SubjectId);
              setActiveTab('browse');
            }}
          />
        )}
      </main>

      {/* Global Interactive Rough-Work Scratchpad Modal */}
      <Scratchpad
        isOpen={isScratchpadOpen}
        onClose={() => setIsScratchpadOpen(false)}
        title={scratchpadTitle}
      />

      {/* Custom Question Solver Modal */}
      <CustomQuestionSolverModal
        isOpen={isCustomSolverOpen}
        onClose={() => setIsCustomSolverOpen(false)}
        onOpenScratchpad={() => openScratchpadWithCustomTitle('Rough Work Scratchpad')}
      />

      {/* Quiet, clean educational footer */}
      <footer className="mt-16 border-t border-slate-200 bg-white py-8 text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-4 h-4 text-indigo-600" />
            <span className="font-bold text-slate-800">AceCommonEntrance</span>
            <span>— Approved Common Entrance Curriculum Solver for Primary 5 & 6 Pupils</span>
          </div>
          <div className="flex items-center gap-4 text-slate-400">
            <span>Mathematics</span>
            <span>·</span>
            <span>English</span>
            <span>·</span>
            <span>Quantitative</span>
            <span>·</span>
            <span>Verbal</span>
            <span>·</span>
            <span>Science</span>
            <span>·</span>
            <span>Social Studies</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
