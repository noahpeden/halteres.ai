/* eslint-disable react/no-unescaped-entities */

import Link from 'next/link';
import HalteresMark from './components/brand/HalteresMark';
import { metadata as simple } from './simple-metadata';

export const generateMetadata = () => ({
  ...simple,
  title: 'Haltēres — Write yourself a professional training program',
  description:
    'A training ledger for self-coached athletes. Describe the work. Respect the equipment you actually have. Generate, edit, and log — no coach required.',
});

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <div className="meander-rule" />
      <section className="relative overflow-hidden">
        <div className="max-w-6xl mx-auto px-4 pt-16 pb-14 sm:pt-24 sm:pb-20">
          <div className="grid gap-12 md:grid-cols-[1.1fr_0.9fr] md:items-center">
            <div>
              <div className="flex items-center gap-3 mb-8">
                <HalteresMark className="w-11 h-11" />
                <div>
                  <p className="athlete-label">From the Greek ἁλτῆρες — jumping weights</p>
                  <p className="text-sm text-[var(--ink-soft)]">A modern training ledger</p>
                </div>
              </div>

              <h1
                className="max-w-3xl text-[var(--ink)]"
                style={{
                  fontFamily: 'var(--halt-display)',
                  fontSize: 'clamp(2.6rem, 5vw, 4.5rem)',
                  lineHeight: 0.95,
                  letterSpacing: '-0.035em',
                  fontWeight: 600,
                }}
              >
                Write the program.
                <span className="block italic text-[var(--clay-deep)]">Then lift it.</span>
              </h1>

              <p className="mt-7 text-lg sm:text-xl text-[var(--ink-soft)] max-w-xl leading-relaxed">
                For athletes who already train and do not want a coach in the middle. Describe the
                work. Name the equipment you actually own. Keep the duration honest — not locked to
                eight weeks.
              </p>

              <div className="mt-9 flex flex-col sm:flex-row gap-3">
                <Link href="/login?tab=signup" className="athlete-btn-primary text-center">
                  Start a program
                </Link>
                <Link href="/login" className="athlete-btn-secondary text-center">
                  I already train here
                </Link>
              </div>
            </div>
            <div className="rounded-[28px] border border-[#e1e2eb] bg-white p-5 shadow-[0_20px_60px_rgba(35,28,90,0.08)] sm:p-7">
              <div className="mb-5 flex items-end justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-[#606174]">
                    Example
                  </p>
                  <h2 className="mt-1 text-2xl font-bold tracking-tight">Today</h2>
                </div>
                <span className="text-sm font-semibold text-[#493ad3]">
                  Your training, in one place
                </span>
              </div>
              <div className="relative overflow-hidden rounded-3xl bg-[#3827ae] p-6 text-white sm:p-8">
                <div
                  aria-hidden="true"
                  className="absolute -right-16 -top-20 h-48 w-48 rotate-45 rounded-[45%] border-2 border-[#9b91ef] opacity-60 shadow-[0_0_0_12px_rgba(155,145,239,0.2),0_0_0_24px_rgba(155,145,239,0.16),0_0_0_36px_rgba(155,145,239,0.12)]"
                />
                <p className="relative text-xs font-bold text-[#87e2d6]">EXAMPLE WORKOUT</p>
                <h3 className="relative mt-4 text-3xl font-bold tracking-tight">
                  Squat &amp; carry
                </h3>
                <p className="relative mt-3 leading-relaxed text-[#d9d5f8]">
                  Back squat
                  <br />
                  Farmer's carry
                  <br />
                  Finish on the bike
                </p>
                <div className="relative mt-6 border-t border-white/25 pt-3 text-xs font-semibold text-[#d9d5f8]">
                  Sample session · 3 movements
                </div>
                <p className="relative mt-4 text-center text-sm font-semibold text-[#a1ede2]">
                  ✦ Adapt with AI
                </p>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-[#e5e5ed] p-4">
                  <p className="text-lg font-bold text-[#4838cf]">Log</p>
                  <p className="text-xs text-[#747385]">Your workouts</p>
                </div>
                <div className="rounded-2xl border border-[#e5e5ed] p-4">
                  <p className="text-lg font-bold text-[#006b60]">Track</p>
                  <p className="text-xs text-[#747385]">Your progress</p>
                </div>
              </div>
            </div>
          </div>
          <dl className="mt-14 grid grid-cols-1 sm:grid-cols-3 gap-0 border-y border-[var(--paper-rule)]">
            {[
              { k: '01', label: 'Hard equipment constraint', value: 'Only what you have' },
              { k: '02', label: 'Writer-first', value: 'No forced wizard' },
              { k: '03', label: 'Your length', value: '1–52 weeks' },
            ].map((item) => (
              <div
                key={item.k}
                className="py-6 sm:px-6 sm:py-7 sm:border-l first:border-l-0 border-[var(--paper-rule)]"
              >
                <dt className="athlete-label mb-2">
                  {item.k} — {item.label}
                </dt>
                <dd
                  className="text-xl text-[var(--ink)]"
                  style={{ fontFamily: 'var(--halt-display)' }}
                >
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="border-t border-[var(--paper-rule)] bg-[var(--sea)] text-[var(--chalk)]">
        <div className="max-w-5xl mx-auto px-4 py-16 sm:py-20">
          <p className="athlete-label !text-[color-mix(in_srgb,var(--chalk)_70%,transparent)] mb-3">
            How it works
          </p>
          <h2
            className="text-3xl sm:text-4xl mb-10"
            style={{ fontFamily: 'var(--halt-display)', fontWeight: 600 }}
          >
            A ledger that writes back.
          </h2>
          <ol className="space-y-7 max-w-2xl">
            {[
              'Open Writer. Say what you want from the next block — influences, injuries, days you can actually show up.',
              'Pick only the equipment in your garage, box, or hotel gym. That list is a hard constraint.',
              'Generate the skeleton. Edit any day. Enhance a week when you want the full coaching notes.',
              'Log the session when you are still chalked. Marks stay. Tomorrow is waiting.',
            ].map((step, i) => (
              <li key={i} className="flex gap-4">
                <span
                  className="font-mono text-sm text-[#a1ede2] w-8 shrink-0"
                  aria-hidden="true"
                >
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span className="text-[color-mix(in_srgb,var(--chalk)_88%,transparent)] leading-relaxed">
                  {step}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <footer className="border-t border-[var(--paper-rule)]">
        <div className="max-w-5xl mx-auto px-4 py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <p className="text-sm text-[var(--ink-soft)]">
            Questions?{' '}
            <a
              href="mailto:noah@halteres.ai"
              className="underline decoration-[var(--clay)] underline-offset-4"
            >
              noah@halteres.ai
            </a>
          </p>
          <div className="flex gap-5 text-sm text-[var(--ink-mute)]">
            <Link href="/privacy-policy">Privacy</Link>
            <Link href="/terms">Terms</Link>
            <Link href="/login">Log in</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
