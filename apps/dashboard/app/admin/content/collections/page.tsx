import CollectionManager from './CollectionManager';
import TeamManager from './TeamManager';
import './collections.css';
export const metadata={title:'Team, Archive & Partner Logos | Landshop Command Center'};
export default function Page(){return <main className="la-page cm-page">
 <header className="la-page-head"><div><p className="cm-kicker">WEBSITE</p><h1>Team, archive &amp; partner logos</h1><p>Edit the team on the About page, add photos, videos and YouTube links to the &quot;From our archive&quot; carousel on the Projects page, and logos to the partner band on the homepage. Changes show on the website within a minute.</p></div></header>
 <TeamManager/>
 <CollectionManager collection="archive" title="From our archive" hint="Photos (JPG, PNG, WebP), videos (MP4, WebM, up to 50 MB) or a YouTube link. Shown three at a time, sliding on their own."/>
 <CollectionManager collection="partner_logos" title="Partner logos" hint="Logos only (PNG or WebP with a transparent background works best). They scroll slowly from right to left on a white band, without links. The band stays hidden until you add a logo."/>
</main>}
