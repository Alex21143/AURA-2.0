import type { Metadata } from "next";
import { AuraInsignia, AuraWordmark, TAGLINE } from "@/components/brand/Brand";
import { Contact, LegalPage, Section } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "About & credits", description: "About AURA, attributions and known limitations." };

export default function AboutPage() {
  return (
    <LegalPage eyebrow="About" title="About & credits">
      <div className="flex flex-col items-start gap-3">
        <AuraWordmark className="h-14 w-auto" title="AURA" />
        <p className="text-[11px] uppercase tracking-[0.38em] text-lavender-200/90">{TAGLINE}</p>
      </div>
      <p>
        AURA is a lo-fi music city: an immersive place to browse R&amp;B, ballads, soft rock and OPM, and listen to previews while the city
        changes with the music.
      </p>

      <Section title="Full-length music from Audius">
        <p>
          Full-length songs, artwork and artist pages come from Audius, an open music platform where independent artists publish their work.
          AURA streams only tracks that artists have made public, never caches or redistributes the audio, and links every song back to its page
          on Audius. Lists are named for the Audius query behind them (for example, &ldquo;Audius trending · Lo-Fi&rdquo;). AURA is not
          affiliated with or endorsed by Audius.
        </p>
      </Section>

      <Section title="Music previews and album artwork">
        <p>
          Previews and album covers are provided courtesy of Apple Music through Apple&apos;s iTunes Search API. Each preview links to the song on
          Apple Music. AURA is not affiliated with or endorsed by Apple.
        </p>
      </Section>

      <Section title="Artist photos">
        <p>
          Artist photos come from Wikimedia Commons and are used under the Creative Commons or public-domain licence shown with each photo, with the
          author credited on the artist&apos;s page. AURA is not affiliated with the Wikimedia Foundation.
        </p>
      </Section>

      <Section title="Original AURA artwork">
        <div className="flex items-start gap-4">
          <AuraInsignia className="mt-1 h-10 w-10 shrink-0 text-lavender-200" />
          <p>
            When an official cover isn&apos;t available, AURA shows one of its own lo-fi illustrations. These carry the AURA insignia, so they
            can&apos;t be mistaken for an official album cover. The AURA Studio tracks are original recordings made for AURA.
          </p>
        </div>
      </Section>

      <Section title="Software">
        <p>
          Built with Next.js, React, three.js and React Three Fiber, Tailwind CSS, Framer Motion, Zustand and Lucide icons. The Geist typeface is
          used under the SIL Open Font License.
        </p>
      </Section>

      <Section title="Known limitations">
        <ul className="list-disc space-y-1 pl-5">
          <li>Songs in AURA&apos;s own catalog (R&amp;B, ballads, soft rock, OPM) are 30-second Apple previews; full-length music comes from Audius.</li>
          <li>Audius tracks that artists have gated (tips, follows, purchases) or restricted can&apos;t be played in AURA and are marked as such.</li>
          <li>The music-reactive world uses real audio levels only in Chrome and Edge, and only for audio the browser allows apps to analyse.</li>
          <li>Some songs have no preview in your region; they are marked &ldquo;Playback unavailable&rdquo;.</li>
          <li>Some artists have no freely licensed photo and show AURA artwork instead.</li>
          <li>On iPhone and iPad, volume is controlled by the device buttons; the in-app slider can&apos;t change it.</li>
          <li>The 3D city needs WebGL; without it, or with reduced motion on, a lighter illustrated backdrop is shown.</li>
        </ul>
      </Section>

      <Section title="Contact">
        <p>
          <Contact />
        </p>
      </Section>
    </LegalPage>
  );
}
