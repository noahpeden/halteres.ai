import Link from 'next/link';
import { metadata } from '../metadata';

export const generateMetadata = () => ({
  ...metadata,
  title: 'Help',
  description: 'Get help with Halteres.',
});

export default function HelpPage() {
  return (
    <main className="min-h-screen bg-[#f5f5fa] text-[#16152d]">
      <section className="bg-[#20145c] px-6 py-20 text-white sm:py-24">
        <div className="mx-auto max-w-4xl">
          <p className="text-xs font-bold uppercase tracking-widest text-[#a1ede2]">Support</p>
          <h1 className="mt-4 text-4xl font-bold tracking-tight sm:text-5xl">How can we help?</h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-[#e2ddf8]">
            Questions about your training, account, or the app? Get in touch.
          </p>
          <a
            href="mailto:noah@halteres.ai"
            className="mt-8 inline-flex rounded-full bg-white px-6 py-3 font-semibold text-[#302397]"
          >
            Email support
          </a>
        </div>
      </section>
      <section className="mx-auto max-w-4xl px-6 py-16 sm:py-20">
        <h2 className="text-2xl font-bold tracking-tight">Getting started</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          <article className="rounded-2xl border border-[#e5e5ed] bg-white p-6">
            <h3 className="text-lg font-bold">Programs</h3>
            <p className="mt-3 leading-relaxed text-[#55566b]">
              Use Writer to describe your training and the equipment you have.
            </p>
          </article>
          <article className="rounded-2xl border border-[#e5e5ed] bg-white p-6">
            <h3 className="text-lg font-bold">Workouts</h3>
            <p className="mt-3 leading-relaxed text-[#55566b]">
              Open a workout to see the session and log your training.
            </p>
          </article>
          <article className="rounded-2xl border border-[#e5e5ed] bg-white p-6">
            <h3 className="text-lg font-bold">AI features</h3>
            <p className="mt-3 leading-relaxed text-[#55566b]">
              Review the in-app permission notice before choosing whether to continue.
            </p>
          </article>
        </div>
      </section>
      <section className="mx-auto max-w-4xl px-6 pb-20">
        <div className="rounded-2xl border border-[#e5e5ed] bg-white p-6 sm:p-8">
          <h2 className="text-2xl font-bold">Still need help?</h2>
          <p className="mt-3 leading-relaxed text-[#55566b]">
            Email support with your question. Please avoid sending sensitive training or account
            information unless it is needed to help.
          </p>
          <a
            className="mt-5 inline-block font-semibold text-[#4838cf] underline"
            href="mailto:noah@halteres.ai"
          >
            noah@halteres.ai
          </a>
          <div className="mt-6 flex flex-wrap gap-5 text-sm font-semibold">
            <Link href="/privacy-policy" className="text-[#4838cf] underline">
              Privacy policy
            </Link>
            <Link href="/terms" className="text-[#4838cf] underline">
              Terms of use
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
