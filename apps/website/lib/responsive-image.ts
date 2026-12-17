/**
 * Speed round (17 Dec 2026). Large photos (1100-2000 px wide, up to 630 KB) were sent to
 * phones and small cards at full size. An 800 px copy of each sits under /r800/ with the same
 * path; the browser picks it whenever the card is small enough and keeps the original for
 * large or sharp screens. Originals are untouched. Regenerate copies with scripts/landshop-r800-images.cjs.
 */
const SMALL_COPIES=new Set<string>([
 "/owner/2026/estate-residential.webp",
 "/owner/2026/garden-building-workers.webp",
 "/owner/2026/famous-building-progress.webp",
 "/owner/2026/garden-field-update.webp",
 "/owner/2026/garden-inspection-filming.webp",
 "/owner/2026/famous-exterior.webp",
 "/owner/2026/famous-kitchen.webp",
 "/owner/2026/famous-dining.webp",
 "/owner/2026/estate-architecture.webp",
 "/owner/2026/famous-project-visitors.webp",
 "/owner/2026/garden-gate-progress.webp",
 "/owner/2026/famous-site-visit.webp",
 "/owner/2026/famous-living.webp",
 "/owner/2026/garden-property-filming.webp",
 "/owner/2026/famous-suite.webp",
 "/owner/2026/famous-completed-homes.webp",
 "/owner/2026/slider-01.webp",
 "/owner/2026/product-grow.webp",
 "/owner/2026/slider-03.webp",
 "/owner/2026/product-incubate.webp",
 "/owner/2026/famous-bedroom.webp",
 "/owner/2026/famous-access.webp",
 "/owner/2026/garden-site-team.webp",
 "/owner/2026/slider-02.webp",
 "/owner/2026/famous-gate.webp",
 "/owner/2026/site-entrance.webp",
 "/owner/2026/site-client-inspection.webp",
 "/owner/2026/product-develop.webp",
 "/owner/2026/garden-construction.webp",
 "/owner/2026/garden-entrance-progress.webp",
 "/owner/2026/project-building-detail.webp",
 "/estates/maiyegun-beach-estate/architectural-concept.webp",
 "/estates/maiyegun-beach-estate/oceanfront-development.webp",
 "/estates/maiyegun-beach-estate/coastal-site.webp",
 "/estates/maiyegun-beach-estate/coastal-road.webp",
 "/estates/blue-diamonds/apartment-view-concept.webp",
 "/estates/blue-diamonds/architectural-layout.webp",
 "/estates/blue-diamonds/apartment-block-concept.webp",
 "/estates/blue-diamonds/townhouse-concept.webp",
 "/estates/blue-diamonds/residences-concept.webp",
 "/estates/blue-diamonds/apartment-concept.webp",
 "/estates/blue-diamonds/entrance-drive-concept.webp",
 "/estates/blue-diamonds/entrance-concept.webp",
 "/estates/green-island/residential-concept.webp",
 "/estates/green-island/site-progress-2.webp",
 "/estates/green-island/community-render.webp",
 "/estates/green-island/masterplan-render.webp",
 "/estates/green-island/site-progress-1.webp",
 "/about/landshop-site-team-huddle.webp",
 "/about/landshop-landmark-building.webp",
 "/about/landshop-white-estate-gate.webp"
]);
export function cardImage(src:string|undefined|null,sizes='(max-width: 700px) 92vw, (max-width: 1100px) 46vw, 420px'):{srcSet?:string;sizes?:string}{
 if(!src||!SMALL_COPIES.has(src))return {};
 return {srcSet:'/r800'+src+' 800w, '+src+' 1500w',sizes};
}
