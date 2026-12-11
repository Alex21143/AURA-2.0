import type { Metadata } from "next";
import { Contact, LegalPage, Section } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Terms", description: "Terms of use for the AURA web app." };

export default function TermsPage() {
  return (
    <LegalPage eyebrow="Terms" title="Terms of use">
      <p>By using AURA you agree to these terms. If you don&apos;t agree, please don&apos;t use the app.</p>

      <Section title="What AURA is">
        <p>
          AURA is a free web app for discovering and listening to music. Full-length songs are streamed from Audius, an open platform where
          independent artists publish their music; AURA plays only tracks that their artists have made publicly streamable and never bypasses
          gated or restricted releases. Songs in AURA&apos;s own catalog play Apple&apos;s official 30-second previews, labelled &ldquo;Preview&rdquo;.
          AURA does not sell music and does not store or redistribute audio files.
        </p>
      </Section>

      <Section title="Music, artwork and photos">
        <ul className="list-disc space-y-2 pl-5">
          <li>Song titles, artist names, album titles, previews and album covers belong to their respective rights holders.</li>
          <li>
            Previews and album artwork are provided by Apple through the iTunes Search API, are streamed from Apple&apos;s servers and link back to
            Apple Music. AURA does not store or redistribute them.
          </li>
          <li>Artist photos come from Wikimedia Commons under the licence shown with each photo, credited to its author.</li>
          <li>
            Images marked with the AURA insignia are original illustrations made for AURA. They are not official album covers and are shown only when
            an official cover is unavailable.
          </li>
          <li>The four AURA Studio tracks are original recordings made for AURA.</li>
          <li>
            Audius tracks, artwork and artist profiles belong to their artists and are streamed from Audius; each links to its page on Audius.
            AURA is not affiliated with or endorsed by Audius.
          </li>
        </ul>
      </Section>

      <Section title="Your use">
        <p>
          Use AURA for personal, non-commercial listening. Don&apos;t try to download or extract the audio or artwork, overload the service, or get
          around its limits or any artist&apos;s access restrictions. Files you play from your own device are your responsibility.
        </p>
      </Section>

      <Section title="No warranty">
        <p>
          AURA is provided &ldquo;as is&rdquo;. Previews, artwork and photos depend on third-party services and may be missing, change or stop
          working at any time. To the extent the law allows, the operator of AURA is not liable for losses arising from using the app.
        </p>
      </Section>

      <Section title="Changes and contact">
        <p>
          These terms may change; the date above shows the latest version. Contact: <Contact />.
        </p>
        <p className="text-sm text-silver-400">
          These terms have not been reviewed by a lawyer. Before a public launch, the operator should have them reviewed for their jurisdiction.
        </p>
      </Section>
    </LegalPage>
  );
}
