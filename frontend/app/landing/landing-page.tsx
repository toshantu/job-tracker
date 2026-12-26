"use client";

import type { CSSProperties, ReactNode } from "react";
import { largeButton, outlineButton, primaryButton, regularButton } from "@/lib/ui";
import { StageMark, type StageKind } from "../stage-mark";
import styles from "./landing-page.module.css";
import { WorkingExample } from "./working-example";

const CODE_URL = "https://github.com/toshantu/job-tracker";

// Classes that several sections share.
const column = "mx-auto w-full max-w-[1256px] px-5 md:px-8 lg:px-12";
const sectionHeading =
  "text-[32px] leading-9 font-semibold tracking-[-0.033em] text-balance md:text-[40px] md:leading-11";
const smallHeading = "text-[19px] leading-[26px] font-semibold tracking-[-0.01em]";

interface SignInProps {
  onSignIn: () => void;
}

// What a visitor sees before signing in: what the app does, and what happens to their data.
export function LandingPage({ onSignIn }: SignInProps) {
  return (
    <div className={styles.page}>
      <Header onSignIn={onSignIn} />
      <main>
        <Opening onSignIn={onSignIn} />
        <HowItWorks />
        <CvCheck />
        <YourData />
        <Closing onSignIn={onSignIn} />
      </main>
      <footer
        className={`${column} flex flex-wrap justify-between gap-x-10 gap-y-2 pt-7 pb-[34px] text-[15px] text-muted`}
      >
        <p>
          Made by Toshantu with Next.js, ASP.NET Core and PostgreSQL. The sign-in flow, OAuth 2.0 with PKCE, is written
          by hand.
        </p>
        <a href={CODE_URL} className="font-medium text-foreground underline underline-offset-4">
          Read the code on GitHub
        </a>
      </footer>
    </div>
  );
}

function Header({ onSignIn }: SignInProps) {
  const link = "underline-offset-4 hover:text-foreground hover:underline";

  return (
    <header className={styles.header}>
      <div className={`${column} flex h-[62px] items-center gap-7 md:h-18`}>
        <span className="mr-auto flex items-center gap-2.5 font-semibold">
          <Logo />
          Job Tracker
        </span>
        <nav aria-label="Page" className="hidden gap-7 text-muted md:flex">
          <a href="#how-it-works" className={link}>
            How it works
          </a>
          <a href="#your-data" className={link}>
            Your data
          </a>
          <a href={CODE_URL} className={link}>
            Code
          </a>
        </nav>
        <button type="button" onClick={onSignIn} className={`${outlineButton} ${regularButton}`}>
          Sign in
        </button>
        <button type="button" onClick={onSignIn} className={`${primaryButton} ${regularButton} ${styles.late}`}>
          Get started
        </button>
      </div>
    </header>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className="size-[26px]">
      <rect width="32" height="32" rx="7" className="fill-logo" />
      <path
        d="M9 16.5l4.5 4.5L23 11"
        fill="none"
        className="stroke-on-brand"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Opening({ onSignIn }: SignInProps) {
  return (
    <>
      <div
        className={`${column} grid gap-[18px] pt-[34px] pb-9 md:grid-cols-[minmax(0,1.86fr)_minmax(0,1fr)] md:items-end md:gap-x-10 md:pt-11 md:pb-12 lg:gap-x-14`}
      >
        <h1 className="text-[46px] leading-none font-semibold tracking-[-0.048em] text-balance md:pb-1 md:text-[54px] lg:text-[68px]">
          Know where every job application stands
        </h1>
        <div className="grid gap-[18px] md:justify-items-start md:pb-1.5">
          <p className="text-lg leading-[27px] text-pretty md:text-[19px] md:leading-[29px]">
            Each application, its interviews and the CV you sent, all in one place.
          </p>
          <button type="button" onClick={onSignIn} className={`${primaryButton} ${largeButton}`}>
            Get started
          </button>
          <p className="text-sm leading-[21px] text-muted">Free, with your Google or GitHub account.</p>
        </div>
      </div>

      <section aria-label="A working example" className="relative pb-[34px]">
        <div aria-hidden="true" className="absolute inset-x-0 top-24 bottom-0 bg-brand md:top-[132px]" />
        <div className={`${column} relative`}>
          <WorkingExample />
          <p className="mt-5 text-on-brand">
            A working example with made-up jobs. Pick a row, or change a status.
          </p>
        </div>
      </section>
    </>
  );
}

const STEPS: { mark: StageKind; title: string; text: string }[] = [
  {
    mark: "Passed",
    title: "Before you apply",
    text: "Paste the job description and your CV. The check lists the keywords your CV is missing.",
  },
  {
    mark: "Passed",
    title: "When you apply",
    text: "Add the company and role, and note which CV and cover letter you sent.",
  },
  {
    mark: "Booked",
    title: "While you wait",
    text: "Add each interview with its date and notes, record how it went, and move the application along.",
  },
];

function HowItWorks() {
  return (
    <section id="how-it-works" className="-scroll-mt-16 overflow-x-clip pt-17 pb-16 md:pt-26 md:pb-[108px]">
      <div className={column}>
        <h2 className={sectionHeading}>How it works</h2>
        <ol className={`${styles.steps} mt-8 grid gap-[34px] md:mt-13 md:grid-cols-3 md:gap-8 lg:gap-14`}>
          {STEPS.map((step) => (
            <li key={step.title} className="relative flex gap-[18px] md:block">
              <StageMark kind={step.mark} className="size-7" />
              <div className="md:mt-[22px]">
                <h3 className={smallHeading}>{step.title}</h3>
                <p className="mt-1.5 max-w-[36ch] text-pretty text-muted">{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

const KEYWORDS = [
  { name: "GraphQL", importance: "Required", found: false },
  { name: "Azure", importance: "Preferred", found: false },
  { name: "GitHub Actions", importance: "Preferred", found: false },
  { name: "C#", importance: "Required", found: true },
  { name: "ASP.NET Core", importance: "Required", found: true },
  { name: "React", importance: "Required", found: true },
  { name: "TypeScript", importance: "Required", found: true },
  { name: "SQL", importance: "Required", found: true },
  { name: "Docker", importance: "Preferred", found: true },
  { name: "OAuth 2.0", importance: "Preferred", found: true },
];

function CvCheck() {
  return (
    <section className="border-y border-line bg-surface py-16 md:py-24">
      <div
        className={`${column} grid items-center gap-x-[88px] gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.32fr)]`}
      >
        <div>
          <h2 className={sectionHeading}>See what your CV is missing before you send it</h2>
          <p className="mt-4 max-w-[46ch] text-pretty text-muted">
            The check compares the keywords in a posting with the words in your CV, required ones first. It is a rough
            guide, not a prediction of what an employer will do.
          </p>
        </div>
        <div className="grid gap-[26px]">
          <KeywordBar importance="Required" />
          <KeywordBar importance="Preferred" />
          <KeywordList heading="Missing from your CV" found={false} />
          <KeywordList heading="Found in your CV" found={true} />
        </div>
      </div>
    </section>
  );
}

function KeywordBar({ importance }: { importance: string }) {
  const group = KEYWORDS.filter((keyword) => keyword.importance === importance);
  const found = group.filter((keyword) => keyword.found).length;

  return (
    <div>
      <p className="text-balance">
        {importance} keywords: {found} of {group.length} found in your CV ({Math.round((100 * found) / group.length)}%)
      </p>
      <div aria-hidden="true" className={`${styles.cells} mt-2.5 flex gap-[3px]`}>
        {group.map((keyword, position) => (
          <span key={keyword.name} className="h-4 flex-1 overflow-hidden rounded-[3px] bg-track">
            {position < found && (
              // The position sets when this one starts to fill, so that they fill one after another.
              <span className="block h-full bg-success" style={{ "--position": position } as CSSProperties} />
            )}
          </span>
        ))}
      </div>
    </div>
  );
}

function KeywordList({ heading, found }: { heading: string; found: boolean }) {
  return (
    <div>
      <h3 className={smallHeading}>{heading}</h3>
      <ul className="mt-3 flex flex-wrap gap-2">
        {KEYWORDS.filter((keyword) => keyword.found === found).map((keyword) => (
          <li
            key={keyword.name}
            // A missing required keyword is the one to act on, so it gets the strong border.
            className={`rounded-md border bg-background px-3 py-1.5 ${
              !found && keyword.importance === "Required" ? "border-foreground" : "border-line"
            }`}
          >
            {keyword.name} <span className="ml-1 text-sm text-muted">{keyword.importance}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function YourData() {
  return (
    <section id="your-data" className="-scroll-mt-16 pt-16 pb-18 md:pt-26 md:pb-28">
      <div className={`${column} grid gap-x-[88px] gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.9fr)]`}>
        <h2 className={sectionHeading}>What happens to your data</h2>
        <ul className="grid gap-x-12 gap-y-[26px] md:grid-cols-2 md:gap-y-10">
          <Fact heading="Accounts are kept apart">
            Every application, interview and document belongs to one account, and nobody else who signs in can see yours.
          </Fact>
          <Fact heading="No password to make">
            You sign in with Google or GitHub. Job Tracker gets your name and email address, never your password.
          </Fact>
          <Fact heading="CV text is not saved">
            A CV check sends your text to an AI provider, Groq, to find keywords. Job Tracker does not store it, and
            first removes links, email addresses and phone numbers where it can spot them.
          </Fact>
          <Fact heading="No files are uploaded">
            You write down which CV you sent. The file itself stays with you.
          </Fact>
        </ul>
      </div>
    </section>
  );
}

function Fact({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <li className="border-t border-edge pt-[18px]">
      <h3 className={smallHeading}>{heading}</h3>
      <p className="mt-1.5 text-pretty text-muted">{children}</p>
    </li>
  );
}

function Closing({ onSignIn }: SignInProps) {
  return (
    <section className="bg-brand py-16 text-on-brand md:pt-23 md:pb-24">
      <div className={`${column} flex flex-wrap items-end justify-between gap-x-16 gap-y-8`}>
        <h2 className="max-w-[13ch] text-[44px] leading-[45px] font-semibold tracking-[-0.043em] text-balance md:text-[60px] md:leading-[60px]">
          Start with the last job you applied for
        </h2>
        <div className="grid w-full gap-[18px] md:w-auto md:justify-items-start">
          <button
            type="button"
            onClick={onSignIn}
            className={`${largeButton} cursor-pointer bg-on-brand font-medium text-brand-ink hover:opacity-90 focus-visible:outline-on-brand`}
          >
            Get started
          </button>
          <p className="text-sm leading-[21px] text-on-brand-muted">Free, with your Google or GitHub account.</p>
        </div>
      </div>
    </section>
  );
}
