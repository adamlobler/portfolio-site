"use client";

import { useState } from "react";

import RadioGroup from "../ui/RadioGroup";

const SIZES = ["small", "medium", "large"] as const;

/**
 * The radio group with nothing to do with themes — which is the claim worth
 * demonstrating, since this component spent its life as the axis control and
 * the axis control is sitting right above it on the same page.
 */
export default function RadioGroupSample() {
  const [size, setSize] = useState<string>("medium");

  return (
    <RadioGroup
      label="Size"
      values={SIZES}
      value={size}
      onValueChange={setSize}
    />
  );
}
