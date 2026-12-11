"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { AutocompleteOption } from "../lib/celestrakPresets";
import type { CelesTrakQuery } from "../types";
import { useSatelliteSuggestions } from "./useSatelliteSuggestions";

type Props = {
  label: string;
  query: CelesTrakQuery;
  placeholder: string;
  selectedLabel: string | null;
  onChangeValue: (value: string) => void;
  onSelectQuery: (query: CelesTrakQuery, selectedTitle: string) => void;
};

export function SatelliteAutocomplete({
  label,
  query,
  placeholder,
  selectedLabel,
  onChangeValue,
  onSelectQuery
}: Props) {
  const inputId = useId();
  const listboxId = `${inputId}-listbox`;
  const selectedId = `${inputId}-selected`;
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [selectionAnnouncement, setSelectionAnnouncement] = useState("");
  const { options, searching, statusMessage, suppressNextFetch } = useSatelliteSuggestions(query, isOpen);

  const showOptions = isOpen && !searching && options.length > 0;
  const showStatus = isOpen && (searching || (options.length === 0 && statusMessage !== null));
  const activeOptionId =
    showOptions && activeIndex >= 0 && options[activeIndex]
      ? `${inputId}-opt-${activeIndex}`
      : undefined;

  useEffect(() => {
    setActiveIndex(-1);
  }, [options]);

  useEffect(() => {
    if (!showOptions || !activeOptionId) {
      return;
    }
    document.getElementById(activeOptionId)?.scrollIntoView({ block: "nearest" });
  }, [showOptions, activeOptionId]);

  function selectOption(option: AutocompleteOption) {
    suppressNextFetch();
    setIsOpen(false);
    setActiveIndex(-1);
    setSelectionAnnouncement(
      `Selected ${option.title}, ${option.nextQuery.type} ${option.nextQuery.value}`
    );
    onSelectQuery(option.nextQuery, option.title);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setActiveIndex(options.length > 0 ? 0 : -1);
        return;
      }
      if (showOptions) {
        setActiveIndex((current) => (current + 1) % options.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!isOpen) {
        setIsOpen(true);
        setActiveIndex(options.length > 0 ? options.length - 1 : -1);
        return;
      }
      if (showOptions) {
        setActiveIndex((current) => (current <= 0 ? options.length - 1 : current - 1));
      }
      return;
    }

    if (event.key === "Enter" && showOptions && activeIndex >= 0 && options[activeIndex]) {
      event.preventDefault();
      selectOption(options[activeIndex]);
      return;
    }

    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      setIsOpen(false);
      setActiveIndex(-1);
    }
  }

  const liveAnnouncement = !isOpen
    ? selectionAnnouncement
    : searching
      ? "Searching CelesTrak satellites"
      : showOptions
        ? `${options.length} suggestion${options.length === 1 ? "" : "s"} available`
        : statusMessage ?? "";

  return (
    <div
      className="autocomplete-wrap"
      ref={containerRef}
      onBlur={(event) => {
        const nextFocus = event.relatedTarget as Node | null;
        if (!containerRef.current?.contains(nextFocus)) {
          setIsOpen(false);
          setActiveIndex(-1);
        }
      }}
    >
      <label htmlFor={inputId}>
        <span>Value</span>
        <input
          id={inputId}
          className="query-input"
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-expanded={showOptions}
          aria-controls={showOptions ? listboxId : undefined}
          aria-activedescendant={activeOptionId}
          aria-describedby={selectedLabel ? selectedId : undefined}
          autoComplete="off"
          spellCheck={false}
          value={query.value}
          placeholder={placeholder}
          onFocus={() => setIsOpen(true)}
          onChange={(event) => {
            setSelectionAnnouncement("");
            setIsOpen(true);
            onChangeValue(event.target.value);
          }}
          onKeyDown={handleKeyDown}
        />
      </label>

      {selectedLabel ? (
        <div id={selectedId} className="autocomplete-selected">
          Selected: {selectedLabel}
        </div>
      ) : null}

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {showStatus ? (
        <div className="autocomplete-popover autocomplete-status">
          {searching ? "Searching CelesTrak..." : statusMessage}
        </div>
      ) : null}

      {showOptions ? (
        <ul
          id={listboxId}
          className="autocomplete-popover autocomplete-listbox"
          role="listbox"
          aria-label={`${label} suggestions`}
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.map((option, index) => {
            const selected = index === activeIndex;
            return (
              <li
                key={option.id}
                id={`${inputId}-opt-${index}`}
                role="option"
                aria-selected={selected}
                className={selected ? "autocomplete-option active" : "autocomplete-option"}
                onMouseDown={(event) => {
                  event.preventDefault();
                  selectOption(option);
                }}
                onMouseEnter={() => setActiveIndex(index)}
              >
                <strong>{option.title}</strong>
                <small>{option.subtitle}</small>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
