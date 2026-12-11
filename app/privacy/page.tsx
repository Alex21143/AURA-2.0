import type { Metadata } from "next";
import { Contact, LegalPage, Section } from "@/components/legal/LegalPage";

export const metadata: Metadata = { title: "Privacy", description: "What AURA stores, what it sends to third parties, and how to clear it." };

export default function PrivacyPage() {
  return (
    <LegalPage eyebrow="Privacy" title="Privacy policy">
      <p>
        This page describes what the AURA web app does with information, based on how the app is built. AURA has no accounts, no advertising and no
        analytics or tracking scripts. If the owner protects the music with a passphrase, signing in stores one session cookie on
        your device (it expires after 30 days, or when you sign out); nothing else about you is kept on the server.
      </p>

      <Section title="Stored on your device">
        <p>AURA keeps the following in your browser&apos;s local storage so the app remembers you between visits. It is not sent to AURA&apos;s server.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Your library: liked songs, saved albums, followed artists, playlists you create, recently played and recent searches.</li>
          <li>Basic details (title, artist, artwork link, duration) of Audius tracks you have seen, so the songs in your library and queue still show after a reload.</li>
          <li>Player state: queue, current position, volume, shuffle and repeat.</li>
          <li>Settings, such as motion, cursor and 3D preferences.</li>
          <li>A cache of artwork lookups (which image belongs to which album or artist), so they are not requested again.</li>
        </ul>
        <p>
          The service worker also caches the app&apos;s own files and pages you have visited, so AURA can open offline. It does not cache audio,
          Apple or Audius content, or other third-party responses.
        </p>
        <p>If your browser supports it and the setting is on, AURA measures the loudness of what is playing, on your device only, to animate the world. Nothing is recorded or sent anywhere.</p>
        <p>
          To remove all of this, use <strong className="text-mist">Settings → Reset AURA</strong>, or clear this site&apos;s data in your
          browser settings.
        </p>
      </Section>

      <Section title="Sent to third parties">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong className="text-mist">Apple (iTunes Search API).</strong> When you play a catalog song or view album artwork, AURA&apos;s server
            asks Apple for the matching preview and cover, sending the song title, artist and album name. The preview audio and cover image are
            then loaded by your browser directly from Apple&apos;s servers, so Apple receives your IP address and normal browser request details.
          </li>
          <li>
            <strong className="text-mist">Audius.</strong> To show music lists, search results and artist pages, AURA&apos;s server sends your search
            words and the requested list, artist or playlist to the Audius API. When you play an Audius song, your browser streams it directly
            from Audius&apos; servers (and loads its artwork from them), so Audius and the node operators that serve the file receive your IP
            address and normal browser request details. Audius may count the play for the artist.
          </li>
          <li>
            <strong className="text-mist">Wikimedia (Wikipedia and Wikimedia Commons).</strong> For artist photos, AURA&apos;s server sends the
            artist&apos;s name to Wikipedia. The photo is loaded by your browser from upload.wikimedia.org, which receives your IP address and request
            details.
          </li>
          <li>
            <strong className="text-mist">Hosting provider.</strong> The service that hosts this deployment (for example, Vercel) processes requests
            to serve the app and may keep standard server logs, including IP addresses.
          </li>
        </ul>
        <p>Each of these services handles that data under its own privacy policy.</p>
      </Section>

      <Section title="Files you open">
        <p>If you play an audio file from your own device, it is read locally by your browser and is not uploaded.</p>
      </Section>

      <Section title="Children">
        <p>AURA is not directed at children and does not knowingly collect personal information from anyone.</p>
      </Section>

      <Section title="Changes and contact">
        <p>
          If this policy changes, the date at the top of this page will change. Questions about privacy can go to <Contact />.
        </p>
        <p className="text-sm text-silver-400">
          This policy is a plain description of the app&apos;s behaviour, not legal advice. Whoever operates a public deployment of AURA is
          responsible for confirming that it meets the privacy laws that apply to them.
        </p>
      </Section>
    </LegalPage>
  );
}
