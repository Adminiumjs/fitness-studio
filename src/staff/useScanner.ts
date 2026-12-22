/** The camera on a screen: on while the screen is up, off the moment it is left, and why it could not start. */
import { useEffect, useRef, useState, type RefObject } from "react";

import { problemOf, startScanner, type CameraProblem, type Scanner } from "../lib/camera.ts";

/** What reads the codes: this device's camera. A page that has none to use can put something else in its place. */
export const camera = { start: startScanner };

export function useScanner(on: boolean, onCode: (text: string) => void, facing: "environment" | "user"): { video: RefObject<HTMLVideoElement | null>; state: "starting" | "on" | CameraProblem } {
  const video = useRef<HTMLVideoElement | null>(null);
  const [state, setState] = useState<"starting" | "on" | CameraProblem>("starting");
  const tell = useRef(onCode);
  tell.current = onCode;
  useEffect(() => {
    if (!on || video.current === null) return;
    let gone = false;
    let scanner: Scanner | null = null;
    setState("starting");
    camera.start(video.current, (text) => tell.current(text), facing).then(
      (s) => {
        if (gone) s.stop();
        else {
          scanner = s;
          setState("on");
        }
      },
      (error: unknown) => !gone && setState(problemOf(error)),
    );
    return () => {
      gone = true;
      scanner?.stop();
    };
  }, [on, facing]);
  return { video, state };
}
