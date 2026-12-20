function makeRelativeSpans(joinLines=1, addSoftHyphens=1) {
  // Keep words inline so browser searches can cross word and line boundaries.
  const paragraphs = [];
  const isBreak = span => span?.firstElementChild?.localName === "br";

  for (const container of document.querySelectorAll("div.p")) {
    const words = [];
    paragraphs.push({container, words});
    const originX = parseFloat(container.style.left || 0);
    const originY = parseFloat(container.style.top || 0);
    container.style.position = "absolute";
    container.style.whiteSpace = "nowrap";

    const spans = container.querySelectorAll("span");
    for (let i = 0; i < spans.length; i++) {
      const span = spans[i];
      const style = span.style;
      style.position = "relative";
      style.display = "inline";
      style.verticalAlign = "top";

      if (isBreak(span)) {
        if (joinLines && i + 1 < spans.length) span.remove();
        else style.left = style.top = "0px";
        continue;
      }

      const x = parseFloat(style.left || 0) - originX;
      const y = parseFloat(style.top || 0) - originY;
      words.push({span, x, y});
      style.left = style.top = "0px";

      // Clip Chrome's selection highlight to the displaced word's own box.
      style.clipPath = "inset(0)";

      let text = span.textContent.replace(/\xa0$/, "");
      while (joinLines && isBreak(spans[i + 1]) && spans[i + 2] &&
             !isBreak(spans[i + 2]) && text.endsWith("-") && !text.endsWith(" -")) {
        // A hard hyphen at a line boundary is indistinguishable from a soft one.
        spans[++i].remove();
        const continuation = spans[++i];
        text = text.slice(0, -1) + (addSoftHyphens ? "\xad" : "") +
          continuation.textContent.replace(/\xa0$/, "");
        continuation.remove();
      }
      if (span.textContent !== text) span.textContent = text;

      // Inline text ignores scaleX. Approximate the requested glyph spacing
      // with the font's zero advance, without using it to position other words.
      const scale = style.transform.match(/scaleX\(([^)]+)\)/);
      if (scale) style.letterSpacing = (parseFloat(scale[1]) - 1) + "ch";
    }
  }

  function align() {
    // Relative offsets don't affect the flow of subsequent words. Read the
    // whole page before writing any offsets, so only one layout is needed.
    // The synchronous passes finish before paint. display:none would prevent
    // measurement, and hiding the page would also hide the scanned image.
    for (const {container, words} of paragraphs) {
      const origin = container.getBoundingClientRect();
      // fitToWidth may already have scaled the page when a bundled font loads.
      const page = container.closest("div.page");
      const scale = page && parseFloat(page.style.width)
        ? page.getBoundingClientRect().width / parseFloat(page.style.width) : 1;
      if (!scale) continue;
      for (const word of words) {
        const rect = word.span.getBoundingClientRect();
        word.dx = word.x - (rect.left - origin.left) / scale;
        word.dy = word.y - (rect.top - origin.top) / scale;
      }
    }
    for (const {words} of paragraphs) {
      for (const {span, dx, dy} of words) {
        if (dx) span.style.left = dx + "px";
        if (dy) span.style.top = dy + "px";
      }
    }
  }

  align();
  if (document.fonts?.status === "loading") {
    document.fonts.ready.then(() => {
      for (const {words} of paragraphs) {
        for (const {span} of words) span.style.left = span.style.top = "0px";
      }
      align();
    });
  }
}
