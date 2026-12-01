'use client';

import { useRef, useState } from 'react';
import { validateGenerateRequest } from '@/lib/validation';
import { HeroMemphisDecor } from './MemphisDecor';
import { ResultSection } from './ResultSection';
import { TopicForm } from './TopicForm';

export function IdeaMachineWorkspace() {
  const [topic, setTopic] = useState('');
  const [context, setContext] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [requestBanner, setRequestBanner] = useState('');
  const [announcement, setAnnouncement] = useState('');

  const [titlesState, setTitlesState] = useState({
    status: 'idle', // 'idle' | 'loading' | 'success' | 'error'
    data: null,
    error: null,
  });

  const [metadataState, setMetadataState] = useState({
    status: 'idle',
    description: null,
    hashtags: null,
    error: null,
  });

  const topicInputRef = useRef(null);
  const contextInputRef = useRef(null);

  const isBusy =
    titlesState.status === 'loading' || metadataState.status === 'loading';

  function focusFirstFieldError(errors) {
    if (errors?.topic) {
      topicInputRef.current?.focus();
    } else if (errors?.context) {
      contextInputRef.current?.focus();
    }
  }

  async function runGeneration(targets) {
    const validated = validateGenerateRequest({ topic, context, targets });
    if (!validated.ok) {
      setFieldErrors(validated.fieldErrors || {});
      setRequestBanner(validated.fieldErrors ? '' : validated.message);
      setAnnouncement(validated.message);
      focusFirstFieldError(validated.fieldErrors);
      return;
    }

    setFieldErrors({});
    setRequestBanner('');

    if (targets.includes('titles')) {
      setTitlesState((prev) => ({ ...prev, status: 'loading', error: null }));
    }
    if (targets.includes('metadata')) {
      setMetadataState((prev) => ({ ...prev, status: 'loading', error: null }));
    }
    setAnnouncement('Generating YouTube metadata…');

    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validated.data),
      });

      const payload = await response.json().catch(() => null);

      if (response.status === 400) {
        setFieldErrors(payload?.fieldErrors || {});
        setRequestBanner(payload?.message || 'Check your input and try again.');
        if (targets.includes('titles')) {
          setTitlesState((prev) => ({
            ...prev,
            status: prev.data ? 'success' : 'idle',
          }));
        }
        if (targets.includes('metadata')) {
          setMetadataState((prev) => ({
            ...prev,
            status: prev.description ? 'success' : 'idle',
          }));
        }
        focusFirstFieldError(payload?.fieldErrors);
        setAnnouncement(payload?.message || 'Validation failed.');
        return;
      }

      if (targets.includes('titles')) {
        if (Array.isArray(payload?.titles) && payload.titles.length === 5) {
          setTitlesState({ status: 'success', data: payload.titles, error: null });
        } else {
          setTitlesState({
            status: 'error',
            data: null,
            error: payload?.errors?.titles || {
              code: 'UNAVAILABLE',
              message: 'Could not generate five YouTube titles.',
            },
          });
        }
      }

      if (targets.includes('metadata')) {
        if (payload?.description && Array.isArray(payload?.hashtags)) {
          setMetadataState({
            status: 'success',
            description: payload.description,
            hashtags: payload.hashtags,
            error: null,
          });
        } else {
          setMetadataState({
            status: 'error',
            description: null,
            hashtags: null,
            error: payload?.errors?.metadata || {
              code: 'UNAVAILABLE',
              message: 'Could not generate description and hashtags.',
            },
          });
        }
      }

      if (payload?.status === 'complete') {
        setAnnouncement('All YouTube metadata generated.');
      } else if (payload?.status === 'partial') {
        setAnnouncement('Partial results ready. One provider reported an error.');
      } else {
        setAnnouncement('Generation failed. Check the error messages for retry options.');
      }
    } catch {
      const networkErr = {
        code: 'UNAVAILABLE',
        message: 'Network error while reaching the Idea Machine server. Check your connection and retry.',
      };
      if (targets.includes('titles')) {
        setTitlesState({ status: 'error', data: null, error: networkErr });
      }
      if (targets.includes('metadata')) {
        setMetadataState({
          status: 'error',
          description: null,
          hashtags: null,
          error: networkErr,
        });
      }
      setAnnouncement(networkErr.message);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (isBusy) return;
    runGeneration(['titles', 'metadata']);
  }

  const titlesText = titlesState.data ? titlesState.data.join('\n') : '';
  const descriptionText = metadataState.description || '';
  const hashtagsText = metadataState.hashtags
    ? metadataState.hashtags.join(' ')
    : '';

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      <header className="relative mb-8 sm:mb-10">
        <HeroMemphisDecor />
        <div className="memphis-card memphis-band--yellow memphis-stripes relative p-6 sm:p-8">
          <div className="-rotate-1 inline-block border-[3px] border-[#111111] bg-[#FFFEF7] px-4 py-2 shadow-[4px_4px_0_#111111]">
            <h1 className="font-display text-3xl sm:text-5xl font-black uppercase tracking-tight leading-none text-[#111111]">
              IDEA MACHINE
            </h1>
          </div>
          <p className="font-readable mt-4 max-w-[65ch] text-base sm:text-lg font-medium leading-relaxed text-[#111111]">
            Enter a song or film topic to generate five YouTube titles with Gemma 2 9B LoRA, plus a video description and hashtags with Gemini.
          </p>
        </div>
      </header>

      <main id="main-content" className="space-y-8">
        {requestBanner ? (
          <div
            role="alert"
            className="memphis-card--compact memphis-band--coral font-readable px-4 py-3 text-sm font-bold text-[#111111]"
          >
            {requestBanner}
          </div>
        ) : null}

        <TopicForm
          topic={topic}
          context={context}
          fieldErrors={fieldErrors}
          isBusy={isBusy}
          topicInputRef={topicInputRef}
          contextInputRef={contextInputRef}
          onTopicChange={(val) => {
            setTopic(val);
            if (fieldErrors.topic) {
              setFieldErrors((prev) => ({ ...prev, topic: undefined }));
            }
          }}
          onContextChange={(val) => {
            setContext(val);
            if (fieldErrors.context) {
              setFieldErrors((prev) => ({ ...prev, context: undefined }));
            }
          }}
          onSubmit={handleSubmit}
        />

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <ResultSection
            id="titles-heading"
            heading="YouTube Titles"
            sourceBadge="Gemma 2 9B LoRA — 5 suggestions"
            band="pink"
            status={titlesState.status}
            emptyMessage="Five tailored title suggestions will appear here once you generate."
            error={titlesState.error}
            copyText={titlesText}
            copyLabel="YouTube titles"
            onRetry={() => runGeneration(['titles'])}
            retryLabel="Retry Titles"
          >
            <ol className="space-y-2.5">
              {titlesState.data?.map((item, idx) => (
                <li
                  key={`${idx}-${item}`}
                  className="flex items-start gap-3 border-2 border-[#111111] bg-[#FFFFFF] p-3"
                >
                  <span className="tabular-nums inline-flex h-6 w-6 shrink-0 items-center justify-center border-2 border-[#111111] bg-[#FFCE5C] text-xs font-extrabold">
                    {idx + 1}
                  </span>
                  <span className="min-w-0 flex-1 break-words text-sm sm:text-base font-semibold leading-snug text-[#111111]">
                    {item}
                  </span>
                </li>
              ))}
            </ol>
          </ResultSection>

          <ResultSection
            id="description-heading"
            heading="YouTube Description"
            sourceBadge="Gemini API — video copy"
            band="teal"
            status={metadataState.status}
            emptyMessage="A ready-to-paste YouTube description will appear here."
            error={metadataState.error}
            copyText={descriptionText}
            copyLabel="YouTube description"
            onRetry={() => runGeneration(['metadata'])}
            retryLabel="Retry Description & Hashtags"
          >
            <div className="max-w-[65ch] whitespace-pre-line break-words text-sm sm:text-base leading-relaxed text-[#111111]">
              {metadataState.description}
            </div>
          </ResultSection>
        </div>

        <ResultSection
          id="hashtags-heading"
          heading="Hashtags"
          sourceBadge="Gemini API — discoverability tags"
          band="yellow"
          status={metadataState.status}
          emptyMessage="Relevant YouTube hashtags will appear here alongside your description."
          error={metadataState.error}
          copyText={hashtagsText}
          copyLabel="hashtags"
          onRetry={() => runGeneration(['metadata'])}
          retryLabel="Retry Description & Hashtags"
        >
          <ul className="flex flex-wrap gap-2.5" aria-label="Generated hashtags">
            {metadataState.hashtags?.map((tag) => (
              <li
                key={tag}
                className="break-all border-2 border-[#111111] bg-[#FFFFFF] px-3 py-1.5 text-sm font-bold text-[#111111] shadow-[3px_3px_0_#111111]"
              >
                {tag}
              </li>
            ))}
          </ul>
        </ResultSection>
      </main>
    </div>
  );
}
