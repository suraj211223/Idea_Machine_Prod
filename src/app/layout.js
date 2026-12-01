import { Jost, League_Spartan } from 'next/font/google';
import './globals.css';

const jost = Jost({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jost',
  display: 'swap',
});

const leagueSpartan = League_Spartan({
  subsets: ['latin'],
  weight: ['700', '800', '900'],
  variable: '--font-league-spartan',
  display: 'swap',
});

export const metadata = {
  title: 'Idea Machine — YouTube Titles, Description & Hashtags',
  description:
    'Focused AI studio for music and film creators: five YouTube title ideas from Gemma 2 9B LoRA, plus a YouTube description and hashtags from Gemini.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${jost.variable} ${leagueSpartan.variable}`}>
      <body>
        <a href="#main-content" className="skip-link font-readable text-sm">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
