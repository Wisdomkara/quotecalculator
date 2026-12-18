"use client";

import * as React from "react";

export interface LoaderProps {
  size?: number;
  text?: string;
}

export const Component: React.FC<LoaderProps> = ({ size = 180, text = "Loading" }) => {
  const letters = text.split("");

  return (
    <main
      role="status"
      aria-live="polite"
      aria-label={text}
      className="fixed inset-0 z-50 flex items-center justify-center bg-gradient-to-b from-[#0f3b6e] via-[#0c2344] to-[#06101f]"
    >
      <div
        className="relative flex select-none items-center justify-center text-sm font-medium tracking-[0.08em]"
        style={{ width: size, height: size }}
      >
        <span aria-hidden="true" className="relative z-10 flex items-center justify-center">
          {letters.map((letter, index) => (
            <span
              key={index}
              className="animate-loaderLetter inline-block text-white opacity-40"
              style={{ animationDelay: `${index * 0.1}s` }}
            >
              {letter === " " ? "\u00A0" : letter}
            </span>
          ))}
        </span>

        <div
          aria-hidden="true"
          className="animate-loaderCircle absolute inset-0 rounded-full"
        />
      </div>
    </main>
  );
};

export const AiLoader = Component;
export default Component;
