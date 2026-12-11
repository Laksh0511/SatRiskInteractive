"use client";

import axios from "axios";
import { useEffect, useRef, useState } from "react";
import { searchSatellites } from "../api";
import {
  filterLocalSuggestions,
  supportsLocalSuggestions,
  type AutocompleteOption
} from "../lib/celestrakPresets";
import type { CelesTrakQuery } from "../types";

const DEBOUNCE_MS = 300;
const CATNR_DIGITS_PATTERN = /^\d{1,9}$/;

export function useSatelliteSuggestions(query: CelesTrakQuery, isOpen: boolean) {
  const skipNextFetchRef = useRef(false);
  const [options, setOptions] = useState<AutocompleteOption[]>([]);
  const [searching, setSearching] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = query.value.trim();

    if (supportsLocalSuggestions(query.type)) {
      skipNextFetchRef.current = false;
      const localOptions = filterLocalSuggestions(query.type, trimmed);
      setOptions(localOptions);
      setSearching(false);
      setStatusMessage(localOptions.length === 0 ? `No matching ${query.type} presets.` : null);
      return;
    }

    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      setSearching(false);
      setOptions([]);
      setStatusMessage(null);
      return;
    }

    if (!trimmed) {
      setOptions([]);
      setSearching(false);
      setStatusMessage(null);
      return;
    }

    if (query.type === "CATNR" && !CATNR_DIGITS_PATTERN.test(trimmed)) {
      setOptions([]);
      setSearching(false);
      setStatusMessage("Enter digits only for NORAD CATNR.");
      return;
    }

    if ((query.type === "NAME" || query.type === "INTDES") && trimmed.length < 2) {
      setOptions([]);
      setSearching(false);
      setStatusMessage("Type at least 2 characters to search CelesTrak.");
      return;
    }

    if (!isOpen) {
      setSearching(false);
      setOptions([]);
      setStatusMessage(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setStatusMessage(null);
      try {
        const response = await searchSatellites(
          { type: query.type, value: trimmed },
          { limit: 12, signal: controller.signal }
        );
        const mapped: AutocompleteOption[] = response.satellites.map((satellite, index) => ({
          id: `${satellite.catalogNumber}-${satellite.name}-${index}`,
          title: satellite.name,
          subtitle: `CATNR ${satellite.catalogNumber}`,
          nextQuery: { type: "CATNR", value: satellite.catalogNumber }
        }));
        setOptions(mapped);
        setStatusMessage(mapped.length === 0 ? "No matching satellites found on CelesTrak." : null);
      } catch (caught) {
        if (axios.isCancel(caught) || controller.signal.aborted) {
          return;
        }
        setOptions([]);
        setStatusMessage(caught instanceof Error ? caught.message : "Search unavailable.");
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query.type, query.value, isOpen]);

  function suppressNextFetch() {
    skipNextFetchRef.current = true;
    setSearching(false);
    setOptions([]);
    setStatusMessage(null);
  }

  return { options, searching, statusMessage, suppressNextFetch };
}
