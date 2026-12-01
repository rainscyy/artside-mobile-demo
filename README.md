# ArtSide mobile preview

Voice-first museum UX adapted from [Stacey’s Little Why prototype](https://stacey628.github.io/LuckyCharmAgent/little-why-app-4.html). Uses its Inter fonts, guide/visitor images and black/white/yellow visual language. The browser layout and speech lifecycle have been reworked for mobile reflow and recovery.

Open https://rainscyy.github.io/artside-mobile-demo/ on a phone. Tap Let’s begin, permit microphone access when prompted, or use Type instead. Enter adds a line break; Send submits. Tap Interrupt & speak to interrupt audio. End visit clears session memory.

This shared preview plays recorded Ava narration with device speech for unrecorded replies. It is not a trained RL agent. It supports optional camera preview and manually selected sample artworks; automatic artwork recognition is not connected. Coral and live-model settings are disabled without a connected local backend. No API keys are included.

Museum images: Harvard Art Museums, linked object records in the interface. Original prototype visual assets: Stacey / Little Why. Age, interests and recent turns are held in this browser tab only. Refresh/end clears them. Browser speech recognition may send audio to the browser vendor.

Verification includes mobile viewport integration tests with simulated recognition/speech events. Real phone microphones, permissions and voice availability still depend on device/browser. This is an exploratory prototype, not an accessibility certification.
