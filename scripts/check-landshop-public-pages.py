#!/usr/bin/env python3
"""Check that Landshop's real public UI is visible, not a stale recovery page.

Run after Namecheap publication. Pure HTTP reads: never creates accounts,
mutates records, or displays personal customer data.
"""
from __future__ import annotations

from html import unescape
from pathlib import Path
from html.parser import HTMLParser
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen
import sys
import time

SITES = {
    "website": "https://landshopnigeria.com",
    "www": "https://www.landshopnigeria.com",
    "portal": "https://portal.landshopnigeria.com",
    "dashboard": "https://app.landshopnigeria.com",
}
# Each expected heading must exist in visible server-rendered text, not only
# buried in Next.js hydration payloads or metadata.
PUBLIC_PAGES = [
    ("website", "/", "Own Land or a Home, 1% Down"),
    ("www", "/", "Own Land or a Home, 1% Down"),
    ("website", "/products", "Develop, Incubate and Grow."),
    ("website", "/develop", "Own land or a home with 1% down."),
    ("www", "/develop", "Own land or a home with 1% down."),
    ("website", "/incubate", "Shared ownership. 70% of the value is yours."),
    ("website", "/grow", "Own your home with 20% down."),
    ("website", "/plans/grow", "Finance your home with a mortgage."),
    ("website", "/plans/develop", "Buy land or a home, outright or in instalments."),
    ("website", "/plans/incubate", "Invest in property without buying it outright."),
    ("website", "/plans/devpro", "Develop with a clearer plan."),
    ("website", "/plans/estatepro", "Build with confidence."),
    ("website", "/projects", "Houses and land you can own."),
    ("website", "/projects/famous-gardens", "Famous Gardens"),
    ("website", "/projects/merit-park", "Merit Park"),
    ("website", "/projects/maiyegun-beach-estate", "Maiyegun Beach Estate"),
    ("website", "/projects/blue-diamonds", "Blue Diamonds Estate"),
    ("website", "/properties/green-island", "Green Island Estate"),
    ("website", "/properties/maiyegun-beach-estate", "Maiyegun Beach Estate"),
    ("website", "/properties/blue-diamonds", "Blue Diamonds Estate"),
    ("website", "/projects/green-island", "Green Island"),
    ("website", "/collections/prime", "Prime Estates."),
    ("website", "/collections/luxury", "Luxury Estates."),
    ("website", "/visit", "Come with questions."),
    ("website", "/careers", "Build meaningful work."),
    ("website", "/locations", "Find your property."),
    ("website", "/investment-calculator", "Investment calculator"),
    ("website", "/mortgage-calculator", "Mortgage calculator"),
    ("website", "/loan-calculator", "Loan calculator"),
    ("website", "/properties", "Property Marketplace"),
    ("website", "/applications", "Your property journey"),
    ("website", "/search", "Search Landshop"),
    ("website", "/about", "Landshop is a social housing company."),
    ("website", "/contact", "Contact Us"),
    ("website", "/insights", "Insights for better property decisions."),
    ("website", "/company/team", "The work behind every decision"),
    ("website", "/testimonials", "What our clients say about us."),
    ("website", "/terms", "Terms & Conditions"),
    ("website", "/privacy", "Privacy Policy"),
    ("website", "/thrift", "Build towards property goals, together"),
    ("website", "/services/property-acquisition", "Property Acquisition"),
    ("website", "/services/advisory", "Property Advisory"),
    ("website", "/services/mortgage", "Mortgage Guidance"),
    ("website", "/services/construction-credit", "Construction Credit Enquiries"),
    ("website", "/grow/beta-mortgage", "Explore a structured route"),
    ("website", "/grow/mortgage-xtra", "Plan a financing journey"),
    ("portal", "/", "Welcome Back"),
    ("portal", "/applications", None),
    ("portal", "/applications/develop-land", None),
    ("portal", "/applications/develop-house", None),
    ("portal", "/applications/incubate-investment", None),
    ("portal", "/applications/beta-mortgage", None),
    ("portal", "/applications/mortgage-xtra", None),
    ("portal", "/applications/develop-inspection", None),
    ("portal", "/applications/mortgage-xtra-inspection", None),
    ("portal", "/calculator", None),
    ("portal", "/support", None),
]
RECOVERY = (
    "Property ownership starts with possibility.",
    "We are preparing secure account registration",
    "registration and account verification are being prepared",
    "sign-in and registration are temporarily unavailable",
)

class VisibleHTML(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.hidden = 0
        self.words = []

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style", "noscript", "template"):
            self.hidden += 1

    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript", "template") and self.hidden:
            self.hidden -= 1

    def handle_data(self, data):
        if not self.hidden:
            self.words.append(data)


def fetch_html(url: str) -> str:
    request = Request(url, headers={"Cache-Control": "no-cache", "User-Agent": "Landshop-Release-Visible-Content/1"})
    last_error = None
    for attempt in range(3):
        try:
            time.sleep(2)
            with urlopen(request, timeout=22) as response:
                if response.status != 200:
                    raise ValueError(f"unexpected status {response.status}")
                typ = response.headers.get("Content-Type", "")
                if "text/html" not in typ:
                    raise ValueError(f"not an HTML page: {typ}")
                content = response.read(4_000_000)
                return content.decode("utf-8", errors="replace")
        except (HTTPError, URLError, ValueError, TimeoutError) as exc:
            last_error = exc
            if attempt < 2:
                time.sleep(2)
    raise RuntimeError(f"page fetch failed: {last_error}")


def check(kind: str, route: str, expected: str | None):
    url = SITES[kind] + route
    html = fetch_html(url)
    if "/_next/" not in html:
        raise AssertionError("response is not a Next.js rendered document")
    if kind in ("website","www"):
        if 'class="ls-glass-header"' not in html:
            raise AssertionError("unified glass navigation is missing from public page")
        if '/media/logo-transparent.png' not in html:
            raise AssertionError("approved transparent logo PNG is not mounted in the shared header")
        if 'class="ls-utility-bar"' not in html:
            raise AssertionError("shared desktop/mobile utility navigation is missing")
        if html.count('class="ls24-global-footer"') != 1:
            raise AssertionError("V24 approved footer must appear exactly once on every public route")
        if html.count('class="ls24-newsletter-section"') != 1:
            raise AssertionError("V24 newsletter must appear exactly once immediately above the global footer")
        if 'class="ls24-footer-main"' not in html:
            raise AssertionError("approved V24 five-column footer is missing")
        if 'class="ls24-carousel-shell"' not in html:
            raise AssertionError("automatic mixed testimonial and article carousel is missing")
        if 'class="ls24-footer-bottom"' not in html:
            raise AssertionError("V24 green legal and social lower bar is missing")
        if 'Stay updated with property news and insights.' not in html:
            raise AssertionError("one-line V24 newsletter is missing")
        if 'name="email"' not in html or '/privacy' not in html:  # 16 Dec 2026 owner document: footer legal row is Privacy policy only
            raise AssertionError("newsletter and legal controls must remain available across every page")
    parser = VisibleHTML()
    parser.feed(html)
    visible = " ".join(" ".join(parser.words).split())
    if expected and expected.casefold() not in unescape(visible).casefold():
        raise AssertionError(f"expected visible page heading missing: {expected}")
    if kind == "portal" and route == "/":
        if 'class="authGlass"' not in html or 'class="authForm"' not in html:
            raise AssertionError("approved glass sign-in and sign-up controls are missing")
        if 'class="authBenefitGlass"' not in html:
            raise AssertionError("approved invest, refer and grow banner is missing")
        if 'One Account.' in visible:
            raise AssertionError("removed portal promotional heading has reappeared")
    if kind == "website" and route == "/about":
        if 'class="content-hero"' in html:
            raise AssertionError("removed About Us hero has returned")
        if 'id="who-we-are"' not in html:
            raise AssertionError("approved Who We Are introduction is missing")
        about_sections = (
            'id="about-landshop-heading"', 'id="about-our-story"',
            'id="about-values"', 'id="about-ceo-message"',
            'id="about-products"', 'id="about-services"',
            'id="about-impact-heading"', 'id="about-why-heading"',
        )
        for section in about_sections:
            if section not in html:
                raise AssertionError(f"About showcase section missing: {section}")
        for asset in ('/about/landshop-landmark-building.webp',
                      '/about/landshop-site-team-huddle.webp',
                      '/about/landshop-white-estate-gate.webp',
                      '/owner/2026/famous-completed-homes.webp'):
            if asset not in html:
                raise AssertionError(f"About showcase owner-photo reference missing: {asset}")
        if "Landshop project team on site" not in visible:
            raise AssertionError("About leadership editorial caption missing")
        if "A growing track record of trust" in visible or "Historical, company-reported figures" in visible:
            raise AssertionError("Removed impact copy has returned")
        if "IMPACT IN NUMBERS" not in visible:
            raise AssertionError("Approved impact heading is missing")
        if 'class="ls-about-timeline-line"' not in html:
            raise AssertionError("Interactive About timeline not rendered")
        if 'aria-label="Landshop impact counters"' not in html:
            raise AssertionError("About animated counters not rendered")
    if kind in ("website", "www") and route == "/":
        if "Estate archival photography is not a current unit offer." in visible:
            raise AssertionError("removed estate archival photography disclaimer has returned")
        # A successful Next.js page must not show stock estate photo archives as live properties.
        if "Explore genuine photographs from Landshop estate archives" in visible:
            raise AssertionError("obsolete estate archive is still substituted for public property listings")
        # 16 Dec 2026 owner document: hero slider (same design, new words), solutions,
        # promise, partner band and testimonials. Article, location and product rows removed.
        if 'data-approved-homepage="social-housing-2026-12"' not in html:
            raise AssertionError("Owner-approved social housing homepage body is missing")
        if 'data-v23-design="cinematic-property-video-preview"' not in html:
            raise AssertionError("approved V23 cinematic property hero not present")
        if 'data-landshop-hero="v16-separated-product-slides"' not in html:
            raise AssertionError("approved V16 distinct-slide homepage is missing")
        if 'data-active-product="DEVELOP"' not in html:
            raise AssertionError("initial Develop slide is not rendered separately")
        if 'class="ls-v23-filter-holder"' in html:
            raise AssertionError("homepage search banner was removed by the owner and has returned")
        for marker in ('ls-sh-solutions', 'ls-sh-promise', 'ls-sh-partners', 'class="lsap-head"', 'class="lsap-kicker"'):
            if marker not in html:
                raise AssertionError("Owner-approved homepage section missing: " + marker)
        for removed in ('lsap-location-track', 'lsap-product-track'):
            if removed in html:
                raise AssertionError("Section removed by the owner has returned: " + removed)
        for label in ("Company", "Insights", "Partnerships", "Explore Develop"):
            if label not in visible:
                raise AssertionError("Owner-approved homepage text missing: " + label)
        for label in ("Previous slide","Next slide"):
            if label not in html:
                raise AssertionError(f"required slider control missing: {label}")
    # 16 Dec 2026 owner document: /develop, /incubate and /grow are social housing solution
    # pages whose decisions open the product's own multi-step portal form.
    if kind in ("website","www") and route in ("/develop","/incubate","/grow"):
        for marker in ('class="ls-sh-page"', 'class="ls-sh-decide"', 'portal.landshopnigeria.com/applications/'):
            if marker not in html:
                raise AssertionError("owner-approved solution page layout is missing: "+marker)
    if kind in ("website","www") and route in ("/products","/plans/develop","/plans/incubate","/plans/grow","/plans/devpro","/plans/estatepro"):
        for marker in ('class="lsp-product lsp-luxury"', 'class="lsp-hero"', 'class="lsp-stats"', 'lsp-faq'):
            if marker not in html:
                raise AssertionError("approved premium product layout is missing: "+marker)
        if 'class="lsp-compact-tabs"' not in html or 'id="lsp-tab-overview"' not in html or 'id="lsp-tab-process"' not in html:
            raise AssertionError("new interactive product detail tabs missing")
        if route != "/products" and 'class="lsp-compact-pathways"' not in html:
            raise AssertionError("compact product-specific pathways missing from server-rendered document")
        if route != "/products" and 'id="lsp-tab-options"' not in html:
            raise AssertionError("Next steps tab and its secure enquiry handoff are missing")
        if route in ("/develop","/incubate","/grow","/plans/develop","/plans/incubate","/plans/grow"):
            if "portal.landshopnigeria.com/applications/" not in html:
                raise AssertionError("secure guided product application links are missing")
    if kind in ("website","www") and (route.startswith("/projects/") or route.startswith("/services/")):
        for marker in ('class="lde"', 'class="lde-gallery"', 'class="lde-side"', 'class="lde-tabs"', 'class="lde-related"'):
            if marker not in html:
                raise AssertionError("approved image-led detail template missing: "+marker)
        if route=="/projects/famous-gardens" and "/media/famous0.webp" not in html:
            raise AssertionError("Famous Gardens owner-supplied gallery missing")
        if route=="/projects/merit-park" and "/media/drone0.webp" not in html:
            raise AssertionError("Merit Park drone gallery missing")
        if route=="/projects/maiyegun-beach-estate" and "/estates/maiyegun-beach-estate/coastal-site.webp" not in html:
            raise AssertionError("New owner-supplied Maiyegun coastal gallery missing")
        if route=="/projects/green-island" and "/estates/green-island/site-progress-1.webp" not in html:
            raise AssertionError("New owner-supplied Green Island historical site gallery missing")
        if route=="/projects/blue-diamonds":
            if "/estates/blue-diamonds/entrance-concept.webp" not in html:
                raise AssertionError("New owner-supplied Blue Diamonds concept gallery missing")
            if "/estates/blue-diamonds/architectural-layout.webp" not in html:
                raise AssertionError("Blue Diamonds owner-provided estate layout missing")
            if "/properties/blue-diamonds" not in html:
                raise AssertionError("Blue Diamonds project must link to the corresponding property overview")
    if kind == "website" and route == "/contact":
        if 'class="lc-v24-photo"' not in html or 'class="contact-enquiry-form"' not in html:
            raise AssertionError("approved Landshop reception image or secure enquiry form is missing")
        if 'class="lc-v24-info-inner"' not in html or 'class="lc-v24-details"' not in html or 'class="lc-v24-form"' not in html:
            raise AssertionError("Contact Us details and the full-width enquiry form must be visible")
        if 'class="lc-map-landscape"' not in html or 'www.google.com/maps' not in html:
            raise AssertionError("Landshop Google Maps landscape embed must be present before the footer")
        if 'www.google.com/maps/search/' not in html:
            raise AssertionError("Current Landshop Google Maps listing link is missing")
    if kind == "website" and route == "/properties":
        if 'class="mk-property-grid"' not in html and 'mk-property-grid ' not in html:
            raise AssertionError("database-backed marketplace grid is not rendered")
        # The approved /properties design deliberately removed the separate
        # sort toolbar. Verify the real connected marketplace search, not a
        # retired control whose absence must not trigger production rollback.
        for marker in ('ls26-market-filter', 'name="query"', 'name="state"',
                       'name="type"', 'Search Properties', 'Sell</button>'):
            if marker not in html:
                raise AssertionError("approved marketplace search is missing: " + marker)
        for obsolete in ('name="sort"', 'mk-toolbar', 'mk-sort-select'):
            if obsolete in html:
                raise AssertionError("removed marketplace sorting toolbar has returned: " + obsolete)
    for legacy in RECOVERY:
        if legacy.casefold() in visible.casefold():
            raise AssertionError("obsolete static recovery-page content is visible")
    return len(html)


def verify_source() -> None:
    """Check routes for client-only carousel slides in source, not SSR initial-slide HTML."""
    homepage = Path("apps/website/components/LandshopHome.tsx").read_text(encoding="utf-8")
    product = Path("apps/website/components/ProductDetailRedesign.tsx").read_text(encoding="utf-8")
    nav = Path("apps/website/components/SiteHeader.tsx").read_text(encoding="utf-8")
    icons = Path("apps/website/components/SiteIcon.tsx").read_text(encoding="utf-8")
    nav_css = Path("apps/website/app/public-icon-27.css").read_text(encoding="utf-8")
    approved_body = Path("apps/website/components/ApprovedHomepageContent.tsx").read_text(encoding="utf-8")
    approved_css = Path("apps/website/app/home-approved-reference.css").read_text(encoding="utf-8")
    location_page = Path("apps/website/app/locations/page.tsx").read_text(encoding="utf-8")
    location_finder = Path("apps/website/components/LocationDiscovery.tsx").read_text(encoding="utf-8")
    location_style = Path("apps/website/app/locations/location-discovery.css").read_text(encoding="utf-8")
    finance = Path("apps/website/components/FinancePlanner.tsx").read_text(encoding="utf-8")
    if '<LocationDiscovery initial={filters} initialGoal={initialGoal}/>' not in location_page:
        raise AssertionError("Location landing page must open with the connected property filter")
    if 'className="lsloc-state-grid"' not in location_finder or 'onClick={()=>destination(location.state)}' not in location_finder:
        raise AssertionError("Location cards must carry selected filters to the next step")
    for goal in ("investment", "mortgage", "loan"):
        if goal not in location_finder or goal not in finance:
            raise AssertionError("Missing routed financial planning goal: " + goal)
    if ".lsloc-filter" not in location_style:
        raise AssertionError("Location filter layout styling is missing")
    if "if(goal!=='browse'&&!selected)" in location_finder or "Select a state or choose one of the location cards below" in location_finder:
        raise AssertionError("Loan, mortgage and investment calculators must not require a state")
    if "const path=goal==='browse'?'/properties':destinations[goal];" not in location_finder:
        raise AssertionError("Calculator navigation must still use the selected purpose")
    if "if(chosenState){query.set('state',chosenState)" not in location_finder:
        raise AssertionError("State cards must still preserve the selected state")
    # 16 Dec 2026 owner content document: the homepage keeps the hero, solutions, promise,
    # partner band and testimonials. The product, location and article rows were removed.
    for marker in ('ls-sh-solutions', 'ls-sh-promise', 'ls-sh-partners', 'reviewPlayback'):
        if marker not in approved_body:
            raise AssertionError("Owner-approved homepage section missing: " + marker)
    for removed in ('lsap-location-track', 'lsap-product-track', 'articlePlayback'):
        if removed in approved_body:
            raise AssertionError("Section removed by the owner has returned: " + removed)
    # Careers belongs inside Company, not in the top-level navigation.
    if " {label:'Careers',eyebrow:" in nav:
        raise AssertionError("Careers must not appear as a top-level header group")
    # Navigation: Home, Company (dropdown), Insights and the Partnerships button.
    for marker in ("{label:'Company'", 'href="/insights"', 'href="/partnerships"', ">Partnerships<",
                   'className="ls-global-search"', "text:'Realtor Portal'"):
        if marker not in nav:
            raise AssertionError("Owner-approved navigation item missing: " + marker)
    for label in ("Insights", "Partnerships"):
        if " {label:'"+label+"',eyebrow:" in nav:
            raise AssertionError(label + " must be a direct link, not a dropdown")
    if "'/thrift'" in nav:
        raise AssertionError("THRIFT must remain unpublished in the public navigation")
    if '<SiteIcon name="chevron" size={18.5}/>' not in nav:
        raise AssertionError("Public dropdown navigation V chevrons are missing")
    if "chevron:'M5.5 9l6.5 6.5L18.5 9'" not in icons:
        raise AssertionError("Navbar V icon has been replaced with a long directional arrow")
    if '.ls-nav-toggle[aria-expanded="true"] .ls-icon-chevron' not in nav_css:
        raise AssertionError("Compact V chevron expand-state rotation is missing from responsive navbar")

    slides = Path("apps/website/lib/social-housing.ts").read_text(encoding="utf-8")
    required = (
        # 16 Dec 2026 owner document: slide words change, slide photos stay as approved.
        "first:'Own Land or a Home,',second:'1% Down'",
        "button:'Explore Develop',href:'/develop'",
        "first:'Own Property',second:'Together'",
        "button:'Explore Incubate',href:'/incubate'",
        "first:'Own Your Home',second:'With 20% Down'",
        "button:'Explore Grow',href:'/grow',secondary:'Calculate my loan',secondaryHref:'/loan-calculator'",
        "image:'/owner/2026/famous-gardens-homepage-2026-11-desktop.jpg',mobileImage:'/owner/2026/famous-gardens-homepage-2026-11-mobile.jpg'",
    )
    for marker in required:
        if marker not in slides:
            raise AssertionError("Approved homepage slide marker missing: " + marker)
    if "import {heroSlides} from '../lib/social-housing';" not in homepage:
        raise AssertionError("Homepage slider must read the owner-approved slide words")
    responsive=Path("apps/website/app/responsive-repairs.css").read_text(encoding="utf-8")
    if "grid-template-columns:repeat(2,minmax(0,1fr))" not in responsive or "flex-wrap:nowrap!important" not in responsive:
        raise AssertionError("Mobile hero CTAs must stay in one row")
    if "--ls-hero-mobile" not in homepage or "window.matchMedia('(max-width: 700px)')" not in homepage:
        raise AssertionError("Hero media must select the optimized mobile variant")
    for slug in ("develop-land","develop-house","develop-inspection",
                 "incubate-investment","beta-mortgage","mortgage-xtra",
                 "mortgage-xtra-inspection"):
        if "slug:'"+slug+"'" not in product:
            raise AssertionError("Product pathway has no approved secure application link: " + slug)
    decisions = Path("apps/website/components/SocialHousing.tsx").read_text(encoding="utf-8")
    for slug in ("develop-land","develop-house","develop-inspection","incubate-investment",
                 "beta-mortgage","mortgage-xtra","mortgage-xtra-inspection"):
        if "'"+slug+"'" not in decisions:
            raise AssertionError("Solution page decision must open its portal form: " + slug)


def main() -> int:
    try:
        verify_source()
    except (AssertionError, OSError) as error:
        print(f"FAILED: Local homepage/product release source validation: {error}", file=sys.stderr)
        return 1
    errors = 0
    for kind, path, heading in PUBLIC_PAGES:
        try:
            size = check(kind, path, heading)
            print(f"PASS {kind}{path}: visible Next.js HTML, {size} bytes", flush=True)
        except Exception as e:
            errors += 1
            print(f"FAIL {kind}{path}: {e}", file=sys.stderr, flush=True)
    if errors:
        print(f"FAILED: {errors}/{len(PUBLIC_PAGES)} public route checks", file=sys.stderr)
        return 1
    print(f"PASS: {len(PUBLIC_PAGES)} public routes visibly render Next.js (not a substitute for authenticated functional tests)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
