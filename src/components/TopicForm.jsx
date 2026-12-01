'use client';

import { Loader2, Sparkles } from 'lucide-react';
import { CONTEXT_MAX_LENGTH, TOPIC_MAX_LENGTH } from '@/lib/validation';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';

export function TopicForm({
  topic,
  context,
  fieldErrors,
  isBusy,
  topicInputRef,
  contextInputRef,
  onTopicChange,
  onContextChange,
  onSubmit,
}) {
  return (
    <section aria-labelledby="form-heading" className="memphis-card p-5 sm:p-7">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <h2
          id="form-heading"
          className="font-display text-xl sm:text-2xl font-extrabold tracking-tight"
        >
          What Are You Releasing?
        </h2>
        <span className="font-readable border-2 border-[#111111] bg-[#FFCE5C] px-2.5 py-0.5 text-xs font-bold">
          Music &amp; Film
        </span>
      </div>

      <form onSubmit={onSubmit} noValidate className="space-y-5">
        <div>
          <label
            htmlFor="topic-input"
            className="font-readable mb-1.5 block text-sm font-bold"
          >
            Song or Film Topic <span aria-hidden="true">*</span>
          </label>
          <Input
            ref={topicInputRef}
            id="topic-input"
            name="topic"
            type="text"
            autoComplete="off"
            required
            maxLength={TOPIC_MAX_LENGTH}
            value={topic}
            onChange={(e) => onTopicChange(e.target.value)}
            placeholder="e.g., Midnight Neon — synthwave short film…"
            aria-required="true"
            aria-invalid={Boolean(fieldErrors.topic)}
            aria-describedby={
              fieldErrors.topic ? 'topic-error topic-helper' : 'topic-helper'
            }
          />
          <div className="mt-1.5 flex items-start justify-between gap-3">
            <p id="topic-helper" className="font-readable text-xs text-[#333333]">
              Name the song, film, scene, or core idea.
            </p>
            <span className="font-readable tabular-nums text-xs text-[#333333]">
              {topic.trim().length}/{TOPIC_MAX_LENGTH}
            </span>
          </div>
          {fieldErrors.topic ? (
            <p
              id="topic-error"
              role="alert"
              className="font-readable mt-2 inline-block border-2 border-[#111111] bg-[#FF6B6B] px-2.5 py-1 text-xs font-bold text-[#111111]"
            >
              {fieldErrors.topic}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="context-input"
            className="font-readable mb-1.5 block text-sm font-bold"
          >
            Creative Context <span className="font-normal text-[#333333]">(optional)</span>
          </label>
          <Textarea
            ref={contextInputRef}
            id="context-input"
            name="context"
            rows={3}
            autoComplete="off"
            maxLength={CONTEXT_MAX_LENGTH}
            value={context}
            onChange={(e) => onContextChange(e.target.value)}
            placeholder="Mood, genre, instruments, cast, release vibe, or story hook…"
            aria-invalid={Boolean(fieldErrors.context)}
            aria-describedby={
              fieldErrors.context
                ? 'context-error context-helper'
                : 'context-helper'
            }
          />
          <div className="mt-1.5 flex items-start justify-between gap-3">
            <p id="context-helper" className="font-readable text-xs text-[#333333]">
              Optional details steer both the Gemma titles and Gemini description.
            </p>
            <span className="font-readable tabular-nums text-xs text-[#333333]">
              {context.trim().length}/{CONTEXT_MAX_LENGTH}
            </span>
          </div>
          {fieldErrors.context ? (
            <p
              id="context-error"
              role="alert"
              className="font-readable mt-2 inline-block border-2 border-[#111111] bg-[#FF6B6B] px-2.5 py-1 text-xs font-bold text-[#111111]"
            >
              {fieldErrors.context}
            </p>
          ) : null}
        </div>

        <div className="pt-1">
          <Button
            type="submit"
            variant="primary"
            disabled={isBusy}
            aria-busy={isBusy}
            className="w-full sm:w-auto"
          >
            {isBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Generating…</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Generate Metadata</span>
              </>
            )}
          </Button>
        </div>
      </form>
    </section>
  );
}
