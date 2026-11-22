"use client";

import { useState } from "react";

import RadioGroup from "../ui/RadioGroup";

const SIZES = ["small", "medium", "large"] as const;
const SHIPPING = ["standard", "express"] as const;

/**
 * The radio group with nothing to do with themes — which is the claim worth
 * demonstrating, since this component spent its life as the axis control and
 * the axis control is sitting right above it on the same page.
 */
export default function RadioGroupSample() {
  const [size, setSize] = useState<string>("medium");
  const [shipping, setShipping] = useState<string>("standard");

  return (
    <div className="flex flex-col gap-stack-md">
      <RadioGroup
        label="Size"
        values={SIZES}
        value={size}
        onValueChange={setSize}
      />
      <div className="theme-row">
        <span className="text-overline uppercase text-content-muted">
          Shipping
        </span>
        <RadioGroup
          label="Shipping"
          values={SHIPPING}
          value={shipping}
          onValueChange={setShipping}
          variant="segment"
        />
      </div>
    </div>
  );
}
