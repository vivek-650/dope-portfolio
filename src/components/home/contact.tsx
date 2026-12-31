"use client";

import Link from "next/link";
import { useState } from "react";
import { tellMini } from "@/components/mini/bus";
import SocialProfileCard from "@/components/social-profile-card";
import { DATA } from "@/data/resume";
import Elastic from "./elastic";
import Head from "./head";

const { contact, socialProfiles } = DATA;

export default function Contact() {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(contact.email);
      setCopied(true);
      tellMini({ say: "Copied. Now you have no excuse." });
      setTimeout(() => setCopied(false), 2200);
    } catch {
      location.href = `mailto:${contact.email}`;
    }
  };

  return (
    <section className="hi" id="hi" data-scene="contact">
      <Head title="Need something built," accent="and someone to own it?">
        I&apos;m open to full-time roles and freelance work. My DMs are the fastest way in.
      </Head>
      <Elastic text="Talk to me" className="hi-name" />
      <div className="floor" data-perch="contact" data-at="0.44" data-scale="1.16" />
      <div className="hi-links">
        <SocialProfileCard profile={socialProfiles.twitter} href={contact.social.Twitter.url} label="X" className="btn">
          DM me on X
        </SocialProfileCard>
        <button type="button" className="btn btn-quiet" onClick={copy}>
          {copied ? "Copied" : contact.email}
        </button>
        <span className="hi-rest">
          <SocialProfileCard profile={socialProfiles.linkedin} href={contact.social.LinkedIn.url} label="LinkedIn">
            LinkedIn
          </SocialProfileCard>
          <SocialProfileCard profile={socialProfiles.github} href={contact.social.GitHub.url} label="GitHub">
            GitHub
          </SocialProfileCard>
          <Link href="/resume">Résumé</Link>
        </span>
      </div>
    </section>
  );
}
