// Dentally treatment notes carry the times as text, e.g.
// "Active treatment time: 30 minutes" / "Total experience time: 60 minutes".
export function parseTreatmentTimes(description: string | null | undefined) {
  if (!description) return { activeTime: null, totalTime: null };

  const activeMatch = description.match(
    /Active treatment time\s*:?\s*(\d+)\s*minutes?/i,
  );
  const totalMatch = description.match(
    /Total experience time\s*:?\s*(\d+)\s*minutes?/i,
  );

  return {
    activeTime: activeMatch ? parseInt(activeMatch[1]) : null,
    totalTime: totalMatch ? parseInt(totalMatch[1]) : null,
  };
}

// Removes the "Active treatment time … Total experience time … (includes …)"
// text from a description for display: the card shows the times separately.
// The stored description keeps it, since parseTreatmentTimes reads it.
export function stripTreatmentTimes(description: string | null | undefined) {
  if (!description) return "";

  return description
    .replace(/Active treatment time\s*:?\s*\d+\s*minutes?\s*[,.;]?/gi, "")
    .replace(
      /Total experience time\s*:?\s*\d+\s*minutes?\s*\.?\s*(\([^)]*\))?\s*\.?/gi,
      "",
    )
    .replace(/<p>(\s|&nbsp;|<br\s*\/?>)*<\/p>/gi, "")
    .replace(/(\s|&nbsp;|<br\s*\/?>)+(<\/p>)?\s*$/i, "$2")
    .trim();
}
