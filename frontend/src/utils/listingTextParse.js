/**
 * Best-effort extraction from pasted brochure text: regex/heuristics only (no ML/agents).
 * Merge result into form state with { ...form, ...parsed }.
 * Many school sites use different headings; we match common phrases and numeric patterns.
 *
 * Handles long pages (e.g. UBC Graduate School) where "TOEFL" and "100" are far apart
 * but "Overall score requirement: 100" appears under the English section.
 */

/** @param {string} raw */
export function parseListingFromFreeText(raw) {
  const text = (raw || "").trim();
  if (!text) return {};

  const out = {};
  const t = text.replace(/\r\n/g, "\n");
  const flat = t.replace(/\s+/g, " ");

  // --- Degree ---
  if (/\bPh\.?\s*D\.?\b|Doctor\s+of\s+Philosophy|\bDoctorate\b/i.test(t) && !/\bM\.?\s*S\.?\b.*\bPh\.?\s*D/i.test(t)) {
    out.degreeLevel = "Ph.D.";
  } else if (
    /\bMSc\b|\bM\.?\s*Sc\.?\b|\bM\.?\s*(?:S|Eng|A)\b\.?|\bMaster(?:'s|s)?\s+of\s+Science\b|\bMaster(?:'s|s)?\s+(?:of\s+)?(?:degree|program)?\b/i.test(t)
  ) {
    out.degreeLevel = "M.S.";
  } else if (/\bMBA\b/i.test(t)) {
    out.degreeLevel = "MBA";
  } else if (/\bB\.?\s*S\.?\b|\bBachelor(?:'s|s)?\b|\bBA\b|\bB\.?\s*A\.?\b/i.test(t) && !out.degreeLevel) {
    out.degreeLevel = "B.S.";
  }

  // --- Entry term ---
  const term =
    t.match(/\bFall\s+20\d{2}\b/i) ||
    t.match(/\bSpring\s+20\d{2}\b/i) ||
    t.match(/\bSummer\s+20\d{2}\b/i) ||
    t.match(/\bWinter\s+20\d{2}\b/i) ||
    t.match(/\bAutumn\s+20\d{2}\b/i) ||
    t.match(/\bSeptember\s+20\d{2}\s+entry\b/i);
  if (term) out.entryTerm = term[0].replace(/\s+entry/i, "");

  // --- GPA (4.0 scale + % / letter bands e.g. UBC "B+ range (76%)") ---
  const gpaPatterns = [
    /(?:minimum|min\.?)\s+(?:cumulative\s+)?GPA[^0-9]{0,16}(\d(?:\.\d{1,2})?)\s*(?:\/\s*4(?:\.0)?)?/i,
    /GPA[^0-9]{0,12}(?:of|≥|>=|at least)\s*(\d(?:\.\d{1,2})?)/i,
    /(\d(?:\.\d{1,2})?)\s*(?:\/\s*4\.0)\s*(?:minimum|min|or higher)/i,
    /(?:grade\s+point|CGPA)[^0-9]{0,16}(\d(?:\.\d{1,2})?)/i,
    /B\+?\s*range[^0-9]{0,24}(\d{1,2})%\s*(?:at|for)/i,
    /minimum\s+overall\s+average[^.]{0,80}?(\d{1,2})%\s+at/i,
  ];
  for (const re of gpaPatterns) {
    const m = flat.match(re);
    if (m) {
      const rawV = m[1];
      if (rawV.includes(".") || parseFloat(rawV) <= 4.5) {
        const v = parseFloat(rawV);
        if (v >= 2 && v <= 4.5) {
          out.minGpa = rawV;
          break;
        }
      } else {
        const pct = parseInt(rawV, 10);
        if (pct >= 60 && pct <= 100) {
          out.minGpa = `${pct}% (letter/percent scale — map to your form if needed)`;
          break;
        }
      }
    }
  }

  // --- TOEFL: allow long text between "TOEFL" and score; prefer "Overall score requirement" in TOEFL section ---
  const beforeIelts = t.split(/\bIELTS\s*:/i)[0] || t;
  const flatBeforeIelts = beforeIelts.replace(/\s+/g, " ");
  const toeflOverall = flatBeforeIelts.match(/Overall\s+score\s+requirement:\s*(\d{2,3})\b/i);
  if (toeflOverall) {
    const n = parseInt(toeflOverall[1], 10);
    if (n >= 60 && n <= 120) out.toeflMin = toeflOverall[1];
  }
  if (!out.toeflMin) {
    const toeflPatterns = [
      /TOEFL(?:\s+iBT)?[\s\S]{0,500}?Overall\s+score\s+requirement:\s*(\d{2,3})\b/i,
      /TOEFL(?:\s+iBT)?[^0-9]{0,120}(?:minimum|min\.?|score|of|:)?\s*(\d{2,3})\b/i,
      /(?:minimum|min\.?)\s+TOEFL[^0-9]{0,40}(\d{2,3})\b/i,
      /iBT[^0-9]{0,40}(\d{2,3})\b/i,
    ];
    for (const re of toeflPatterns) {
      const m = flat.match(re) || t.match(re);
      if (m) {
        const n = parseInt(m[1], 10);
        if (n >= 60 && n <= 120) {
          out.toeflMin = m[1];
          break;
        }
      }
    }
  }

  // --- IELTS: section after "IELTS:" ---
  if (!out.ieltsMin) {
    const ieltsSection = t.split(/\bIELTS\s*:/i)[1] || "";
    const flatIelts = ieltsSection.replace(/\s+/g, " ");
    const ieltsOverall = flatIelts.match(/Overall\s+score\s+requirement:\s*(\d(?:\.\d)?)\b/i);
    if (ieltsOverall) {
      const v = parseFloat(ieltsOverall[1]);
      if (v >= 4 && v <= 9) out.ieltsMin = ieltsOverall[1];
    }
  }
  if (!out.ieltsMin) {
    const ieltsPatterns = [
      /IELTS(?:\s+Academic)?[^0-9]{0,80}(?:minimum|min\.?|overall|band|score)?\s*(\d(?:\.\d)?)\b/i,
      /(?:minimum|min\.?)\s+IELTS[^0-9]{0,24}(\d(?:\.\d)?)\b/i,
      /overall\s+band[^0-9]{0,12}(\d(?:\.\d)?)\b/i,
    ];
    for (const re of ieltsPatterns) {
      const m = flat.match(re);
      if (m) {
        const v = parseFloat(m[1]);
        if (v >= 4 && v <= 9) {
          out.ieltsMin = m[1];
          break;
        }
      }
    }
  }

  // --- GRE (phrase can be "The GRE is not required" — do not use [^.] only) ---
  if (/\bGRE\b/i.test(t)) {
    if (/\bGRE\b[\s\S]{0,200}?(?:not\s+required|not\s+accepted|optional|waived)/i.test(t)) {
      out.greGeneral = "GRE not required (parsed from paste — verify).";
    } else {
      const greQ = flat.match(/GRE\s*(?:Q|Quant|Quantitative)[^0-9]{0,12}(\d{3})\b/i);
      const greV = flat.match(/GRE\s*(?:V|Verbal)[^0-9]{0,12}(\d{3})\b/i);
      const parts = [];
      if (greQ) parts.push(`Q ${greQ[1]}`);
      if (greV) parts.push(`V ${greV[1]}`);
      if (parts.length) out.greGeneral = parts.join("; ");
    }
    if (/\bGRE\s+Subject\b|\bSubject\s+test\b/i.test(t)) {
      out.greSubject = /GRE\s+Subject[^.]{0,120}/i.exec(flat)?.[0]?.trim() || "GRE Subject — see program page (parsed).";
    }
  }

  // --- Duolingo / PTE ---
  if (/\bDuolingo\b/i.test(t)) {
    const d = flat.match(/Duolingo[^0-9]{0,20}(\d{2,3})\b/i);
    if (d) out.englishExemption = `Duolingo English Test minimum ${d[1]} (verify official policy).`;
  } else if (/\bPTE\b|\bPearson\b/i.test(t)) {
    const p = flat.match(/PTE[^0-9]{0,16}(\d{1,2})\b/i);
    if (p) out.englishExemption = `PTE Academic minimum ${p[1]} (verify).`;
  }

  // --- URLs (prefer program/calendar over social) ---
  const urls = [...t.matchAll(/https?:\/\/[^\s)\]'"<>]+/gi)].map((m) => m[0].replace(/[.,;:)]+$/, ""));
  if (urls.length) {
    const preferred = urls.find((u) =>
      /admission|graduate|program|apply|prospectus|calendar|\.edu\/|faculty|department/i.test(u),
    );
    const skipSocial = (u) => !/facebook|twitter|youtube|instagram|linkedin\.com\/share/i.test(u);
    const picked =
      preferred && skipSocial(preferred)
        ? preferred
        : urls.find((u) => skipSocial(u)) || urls[0];
    out.websiteUrl = picked;
  }

  // --- Email ---
  const email = flat.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i);
  if (email) out.contactEmail = email[0];

  // --- Application fee (allow decimals e.g. $118.50) ---
  const appFee =
    flat.match(/application\s+fee\s+\$?\s*(\d+(?:\.\d{2})?)\b/i) ||
    flat.match(/application\s+fee[^$\d]{0,8}\$(\d+(?:\.\d{2})?)\b/i) ||
    flat.match(/non-?refundable\s+fee[^$]{0,12}\$(\d+(?:\.\d{2})?)\b/i) ||
    flat.match(/\$\s*(\d+(?:\.\d{2})?)\s*(?:USD)?\s*(?:application|processing)\s+fee/i);
  if (appFee) {
    out.feeAmount = `$${appFee[1]}`;
  } else {
    const loose = flat.match(/\$(\d{2,4}(?:\.\d{2})?)\b/);
    if (loose) out.feeAmount = `$${loose[1]}`;
  }

  // --- Funding / stipend ($32,171/year style) ---
  if (/\bfull\s+funding\b|\bfully\s+funded\b|\bRA\/TA\b|\bassistantship\b|\bFunding\s+Packages\b/i.test(t)) {
    out.funding = "Funding / packages mentioned in paste — verify amounts.";
  }
  const stip =
    flat.match(/\$\s*(\d{1,3}(?:,\d{3})+)\s*(?:\/\s*(?:yr|year)|per\s+year)/i) ||
    flat.match(/\$\s*(\d{1,3}(?:,\d{3})+)\/yr\b/i);
  if (stip) out.stipend = `$${stip[1]} / yr`;

  // --- Deadlines ---
  const lines = t.split("\n").map((l) => l.trim()).filter(Boolean);
  const deadlineLineRe =
    /deadline|due\s+date|closes?|closing|submit\s+by|priority\s+date|round\s*\d|early\s+decision|regular\s+decision|final\s+date|not\s+yet\s+configured|check\s+back/i;
  const dateInLine =
    /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2},?\s+20\d{2}\b|\b\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)[a-z]*\.?\s+20\d{2}\b|\b20\d{2}-\d{2}-\d{2}\b|\b\d{1,2}\/\d{1,2}\/20\d{2}\b/i;
  const deadlineLines = lines.filter(
    (line) => deadlineLineRe.test(line) || (dateInLine.test(line) && /apply|application|admission/i.test(line)),
  );

  /** Admission steps like "2) Meet Deadlines" often need the next lines (e.g. "not yet configured…"). */
  const deadlineSubsections = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (
      /^\d+\)\s*(?:meet\s+deadlines|check\s+eligibility|prepare\s+application|apply\s+online)/i.test(line) ||
      (/meet\s+deadlines/i.test(line) && line.length < 120)
    ) {
      for (let j = 0; j < 8 && i + j < lines.length; j++) {
        const ln = lines[i + j];
        if (j > 1 && /^\d+\)\s/.test(ln)) break;
        deadlineSubsections.push(ln);
      }
    }
  }
  function mergeUniqueOrdered(a, b) {
    const seen = new Set();
    const out = [];
    for (const x of [...a, ...b]) {
      if (!seen.has(x)) {
        seen.add(x);
        out.push(x);
      }
    }
    return out;
  }
  const combinedDeadlines = mergeUniqueOrdered(deadlineLines, deadlineSubsections);
  if (combinedDeadlines.length) {
    out.deadlinesText = combinedDeadlines.slice(0, 25).join("\n");
  }

  /** Lines that look like document requirements (no fixed "program detail" heading on every site). */
  const docHintLines = lines.filter((ln) =>
    /transcript|letter(?:s)?\s+of\s+reference|recommendation|statement\s+of\s+(?:purpose|interest)|\bCV\b|résumé|resume|writing\s+sample|diversity\s+statement|supervision/i.test(
      ln,
    ),
  );
  if (docHintLines.length) {
    out.documentsSectionText = docHintLines.slice(0, 24).join("\n");
  }

  // --- Key dates ---
  const keyLines = lines.filter(
    (line) =>
      /portal\s+open|decision|notification|release|orientation|reply\s+deadline|April\s+15/i.test(line) && dateInLine.test(line),
  );
  if (keyLines.length) {
    out.keyDatesText = keyLines.slice(0, 8).join("\n");
  }

  // --- Program title: skip nav junk ("Skip to main content"); prefer "Master of Science in …" ---
  const titleFromLabel = t.match(/(?:^|\n)\s*(?:Program(?:me)?|Degree|Course)\s*[:—\-]\s*(.{1,120})/i);
  if (titleFromLabel) {
    out.programTitle = titleFromLabel[1].trim();
  } else {
    const degreeTitleLine = lines.find(
      (l) =>
        /^(?:Master|Doctor|Bachelor)\s+of\s+/i.test(l) &&
        l.length < 180 &&
        !/breadcrumb|navigation|search|skip\s+to/i.test(l),
    );
    if (degreeTitleLine) {
      out.programTitle = degreeTitleLine.replace(/^Picture\s+for\s+[^\s]+\s+/i, "").trim();
    } else {
      const firstLine = lines[0];
      if (firstLine && firstLine.length < 140 && !/^http/i.test(firstLine) && !/skip\s+to/i.test(firstLine)) {
        if (/Ph\.?\s*D|MSc|M\.?\s*S|Master|Bachelor|Computer|Engineering|Science|Statistics|Program/i.test(firstLine)) {
          out.programTitle = firstLine.replace(/^[-•*\s]+/, "").trim();
        }
      }
    }
  }

  // --- Program description: prefer narrative (Overview); skip nav + English-score blocks ---
  const paras = t.split(/\n\s*\n/).map((p) => p.trim()).filter((p) => p.length > 80);
  const looksLikeScoreBlock = (s) => /^TOEFL:|^IELTS:|^English\s+Language|Overall\s+score\s+requirement/i.test(s.trim());
  const capDesc = (s) => (s.length > 2800 ? `${s.slice(0, 2800)}…` : s);

  if (paras.length >= 2 && paras[0].length < 4000) {
    const first = paras[0];
    if (!/^skip\s+to|ubc\s+search|main\s+navigation/i.test(first) && !looksLikeScoreBlock(first)) {
      out.programDescription = capDesc(first);
    }
  } else if (paras.length === 1 && paras[0].length > 280 && paras[0].length < 4000) {
    const one = paras[0];
    const title = out.programTitle;
    if (title && one.includes(title) && one.length > title.length + 40) {
      const idx = one.indexOf(title);
      const rest = (idx >= 0 ? one.slice(idx + title.length) : one).replace(/^[\s:—\-]+/, "").trim();
      if (rest.length >= 80 && !looksLikeScoreBlock(rest)) out.programDescription = capDesc(rest);
    } else if (!title && !/^skip\s+to/i.test(one) && !looksLikeScoreBlock(one)) {
      out.programDescription = capDesc(one);
    }
  }

  /** If still no description, grab lines after standalone headings (sites use "Overview" not "Program detail"). */
  if (!out.programDescription) {
    const overviewSnips = [];
    for (let i = 0; i < lines.length; i++) {
      if (/^(overview|quick\s+facts|what makes the program unique)$/i.test(lines[i].trim())) {
        for (let j = 1; j <= 4 && i + j < lines.length; j++) {
          const ln = lines[i + j];
          if (ln.length > 40 && ln.length < 1200) overviewSnips.push(ln);
        }
      }
    }
    if (overviewSnips.length) {
      out.programDescription = overviewSnips.slice(0, 3).join("\n\n");
    }
  }

  return out;
}
