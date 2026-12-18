"use client";

import * as React from "react";
import { BorderBeam as BaseBorderBeam } from "border-beam";
import type {
  BorderBeamProps,
  BorderBeamSize,
  BorderBeamTheme,
  BorderBeamColorVariant,
} from "border-beam";
import { useTheme } from "@/app/theme-provider";

export type {
  BorderBeamProps,
  BorderBeamSize,
  BorderBeamTheme,
  BorderBeamColorVariant,
};

export const BorderBeam = React.forwardRef<HTMLDivElement, BorderBeamProps>(
  function BorderBeam({ theme, ...props }, ref) {
    const { theme: appTheme } = useTheme();
    return <BaseBorderBeam ref={ref} theme={theme ?? appTheme} {...props} />;
  },
);

export default BorderBeam;
