export interface HierarchyMetadata {
  chapter: string | null;
  section: string | null;
  subsection: string | null;
}

export class HierarchyParserService {
  /**
   * Tracks the current hierarchy state given a line of text.
   * Matches patterns like:
   * "1. Introduction" -> Chapter
   * "1.1 Overview" -> Section
   * "1.1.1 Details" -> Subsection
   */
  updateHierarchy(line: string, currentState: HierarchyMetadata): HierarchyMetadata {
    const newState = { ...currentState };
    const trimmed = line.trim();

    if (!trimmed) return newState;

    // We only consider it a heading if it starts with digits and dots, followed by text, and is relatively short.
    // E.g., "1. General Requirements"
    if (trimmed.length > 150) return newState; // Too long for a heading

    // Subsection: X.Y.Z Text
    const subSectionMatch = trimmed.match(/^(\d+\.\d+\.\d+)\s+(.+)$/);
    if (subSectionMatch) {
      newState.subsection = trimmed;
      return newState;
    }

    // Section: X.Y Text
    const sectionMatch = trimmed.match(/^(\d+\.\d+)\s+(.+)$/);
    if (sectionMatch) {
      newState.section = trimmed;
      newState.subsection = null; // reset lower level
      return newState;
    }

    // Chapter: X. Text or Chapter X: Text
    const chapterMatch = trimmed.match(/^(\d+\.|Chapter\s+\d+:?)\s+(.+)$/i);
    if (chapterMatch) {
      newState.chapter = trimmed;
      newState.section = null;
      newState.subsection = null;
      return newState;
    }

    return newState;
  }
}

export const hierarchyParserService = new HierarchyParserService();
