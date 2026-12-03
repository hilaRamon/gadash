/** Full date "DD.MM.YYYY": two day digits, two month digits, four year digits, dots between. */
export const FULL_DATE_SAMPLE = "00.00.0000";

/**
 * CSS minimum so a full date stays on one line.
 * `ch` is the width of "0", so the sample fits; `1.5rem` covers the widest
 * horizontal cell padding (0.75rem on each side). Use with `box-sizing: border-box`.
 */
export const DATE_COLUMN_MIN_WIDTH = `calc(${FULL_DATE_SAMPLE.length}ch + 1.5rem)`;

/** SheetJS column width in characters (`wch`), the same length as a full date. */
export const DATE_COLUMN_EXCEL_WIDTH = FULL_DATE_SAMPLE.length;
