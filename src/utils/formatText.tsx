import React from 'react';

/**
 * Renders question text safely, converting `__word__` or `<u>word</u>` markers
 * into distinctly underlined text for English synonym/antonym and emphasis questions.
 */
export function FormattedQuestionText({ text }: { text: string }) {
  // Split on __...__ or <u>...</u>
  const parts = text.split(/(__[^_]+__|<u>[^<]+<\/u>)/g);

  return (
    <>
      {parts.map((part, index) => {
        if (part.startsWith('__') && part.endsWith('__') && part.length > 4) {
          const inner = part.slice(2, -2);
          return (
            <u
              key={index}
              className="underline decoration-2 underline-offset-4 decoration-indigo-600 font-bold text-slate-950"
            >
              {inner}
            </u>
          );
        }
        if (part.startsWith('<u>') && part.endsWith('</u>') && part.length > 7) {
          const inner = part.slice(3, -4);
          return (
            <u
              key={index}
              className="underline decoration-2 underline-offset-4 decoration-indigo-600 font-bold text-slate-950"
            >
              {inner}
            </u>
          );
        }
        return <React.Fragment key={index}>{part}</React.Fragment>;
      })}
    </>
  );
}

/**
 * Removes underline markers (`__...__` / `<u>...</u>`) for plain-text search and speech synthesis.
 */
export function stripQuestionFormatting(text: string): string {
  return text.replace(/__([^_]+)__/g, '$1').replace(/<u>([^<]+)<\/u>/g, '$1');
}
