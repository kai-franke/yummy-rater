import { css } from "@emotion/react";
import localFont from "next/font/local";

// The same Latin Roboto family, served locally so production builds do not
// depend on the availability or CSS format of Google Fonts. See fonts/Roboto-OFL.txt.
const roboto = localFont({
  src: "./fonts/roboto-latin.woff2",
  weight: "100 500",
  display: "swap",
});

export const global = css`
  :root {
    --scanner-background: #F4F2F1;
    --scanner-focus-marks: #ffffff85;
    --scanner-focus-marks-inactive: #7B7773;
  }

  body {
    font-family: ${roboto.style.fontFamily};
    margin: 0;
  }
`;
