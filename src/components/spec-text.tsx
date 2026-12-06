import { Fragment } from "react";

/** "22 ayar · 3,508 g" with each part kept on one line, so a unit never wraps away from its number. */
export function SpecText({ text }: { text: string }) {
  const parts = text.split(" · ");
  return parts.map((part, index) => (
    <Fragment key={index}>
      <span style={{ whiteSpace: "nowrap" }}>{index < parts.length - 1 ? `${part} ·` : part}</span>
      {index < parts.length - 1 && " "}
    </Fragment>
  ));
}
