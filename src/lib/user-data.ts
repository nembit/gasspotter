"use client";
import { KEYS } from "./backup";
import { NO_DISCOUNTS, parseDiscounts } from "./discounts";
import { NO_EXPENSES, parseExpenses } from "./expenses";
import { NO_FILTERS, parseFilters } from "./filters";
import { NO_FILL_UPS, parseFillUps } from "./fill-ups";
import { EMPTY_GARAGE, NO_SERVICE, parseGarage, parseService } from "./garage";
import { DEFAULT_PREFERENCES, NO_RECENTS, NO_SAVED, parsePreferences, parseRecents, parseSaved } from "./preferences";
import { DEFAULT_SETTINGS, NO_NOTES, NO_PLACES, parseNotes, parsePlaces, parseSettings } from "./settings";
import { useStoredState } from "./use-stored-state";

/** One hook per thing the app remembers. Every component using one sees the same value. */
export const usePreferences = () => useStoredState(KEYS.preferences, DEFAULT_PREFERENCES, parsePreferences);
export const useRecents = () => useStoredState(KEYS.recents, NO_RECENTS, parseRecents);
export const useSavedIds = () => useStoredState(KEYS.saved, NO_SAVED, parseSaved);
export const useHiddenIds = () => useStoredState(KEYS.hidden, NO_SAVED, parseSaved);
export const useNotes = () => useStoredState(KEYS.notes, NO_NOTES, parseNotes);
export const usePlaces = () => useStoredState(KEYS.places, NO_PLACES, parsePlaces);
export const useFilters = () => useStoredState(KEYS.filters, NO_FILTERS, parseFilters);
export const useSettings = () => useStoredState(KEYS.settings, DEFAULT_SETTINGS, parseSettings);
export const useGarage = () => useStoredState(KEYS.garage, EMPTY_GARAGE, parseGarage);
export const useService = () => useStoredState(KEYS.service, NO_SERVICE, parseService);
export const useFillUps = () => useStoredState(KEYS.fillUps, NO_FILL_UPS, parseFillUps);
export const useExpenses = () => useStoredState(KEYS.expenses, NO_EXPENSES, parseExpenses);
export const useDiscounts = () => useStoredState(KEYS.discounts, NO_DISCOUNTS, parseDiscounts);
