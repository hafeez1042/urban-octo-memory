/** The driver returns these as text, because a JavaScript number cannot hold every digit. */
export const isExactNumber = (type = "") => type === "DECIMAL" || type === "BIGINT";

const withoutZerosAtTheEnd = (value: unknown) => {
  const text = String(value);
  if (!text.includes(".")) return text;
  let end = text.length;
  while (text[end - 1] === "0") end--;
  return text.slice(0, text[end - 1] === "." ? end - 1 : end);
};

/** `10.5` is stored as "10.50". Compared as text: rounding must never hide a change. */
export const isSameNumber = (left: unknown, right: unknown) =>
  withoutZerosAtTheEnd(left) === withoutZerosAtTheEnd(right);
