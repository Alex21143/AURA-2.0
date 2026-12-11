import { PLACE_MAP, type PlaceId } from "@/lib/journey";

/**
 * Scroll the home page so the camera arrives exactly at a place (its path parameter sits under the
 * focus line). Returns false when not on the home page. Normal browser scrolling does the rest.
 */
function targetY(u: number): number | null {
  for (const el of document.querySelectorAll<HTMLElement>("[data-u-from]")) {
    const from = Number(el.dataset.uFrom);
    const to = Number(el.dataset.uTo);
    if (to > from && u >= from && u <= to) {
      const r = el.getBoundingClientRect();
      return Math.max(0, r.top + window.scrollY + ((u - from) / (to - from)) * r.height - window.innerHeight * 0.5);
    }
  }
  return null;
}

export function scrollToPlace(place: PlaceId, behavior: ScrollBehavior = "smooth"): boolean {
  const u = PLACE_MAP.get(place)!.u;
  const y = targetY(u);
  if (y === null) return false;
  window.scrollTo({ top: y, behavior });
  // Content can change height while we scroll past it (lists finishing loading). When the scroll
  // settles, re-aim once so we still arrive exactly at the place.
  let done = false;
  const correct = () => {
    if (done) return;
    done = true;
    window.removeEventListener("scrollend", correct);
    const again = targetY(u);
    if (again !== null && Math.abs(again - window.scrollY) > 24) window.scrollTo({ top: again, behavior: "auto" });
  };
  window.addEventListener("scrollend", correct, { once: true });
  window.setTimeout(correct, behavior === "smooth" ? 1600 : 50);
  return true;
}
