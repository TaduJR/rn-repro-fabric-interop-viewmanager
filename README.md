# Reproducer: Fabric interop turns a missing native component into a fatal crash

Reproducer for a React Native **New Architecture** bug: when a Fabric component's native code is not present in the app binary, the surface is torn down with `IllegalViewOperationException` from the mounting phase, instead of rendering the `UnimplementedNativeView` placeholder that React Native provides for exactly this case.

- **React Native version:** 0.86.0 (latest stable at time of writing)
- **Platform:** Android crashes; iOS renders the placeholder correctly (see below)
- **Dependencies:** `react` and `react-native` only — the whole reproducer is [`App.tsx`](./App.tsx), using core APIs
- **Node:** 24 or newer. This project's config files are TypeScript (`metro.config.ts`, `babel.config.ts`, `eslint.config.ts`), and Metro loads them through Node's native type stripping.
- **Upstream issue:** <!-- paste the react/react-native issue link here -->

## What it demonstrates

`App.tsx` registers a native component the way Codegen registers every Fabric component — `NativeComponentRegistry.get(name, viewConfigProvider)`, a static view config with no handshake against the native side — using a name that no native code provides:

```tsx
const MissingNativeComponent = NativeComponentRegistry.get<ViewProps>(
  'ThisNativeComponentIsNotInTheBinary',
  () => ({
    uiViewClassName: 'ThisNativeComponentIsNotInTheBinary',
    bubblingEventTypes: {},
    directEventTypes: {},
    validAttributes: { style: { height: true, backgroundColor: true } },
  }),
);
```

This puts the app in the same state as one whose native dependency is installed in JavaScript but absent from the binary — the normal state of an app that added a native library and has not rebuilt, or that runs a development or release build produced before the dependency was added.

**Expected:** mounting a component that exists in neither the C++ `ComponentDescriptorRegistry` nor the platform view registry renders `UnimplementedNativeView` — a visible placeholder in debug, an empty view in release — with a diagnostic naming the component.

**Actual on Android:** the surface crashes in the mounting phase.

**Actual on iOS:** the placeholder renders and the app keeps running — `Unimplemented component: <ThisNativeComponentIsNotInTheBinary>`.

The platforms diverge because iOS validates the interop assumption and Android does not. `RCTComponentViewFactory` tries the legacy interop path only after checking that the view manager actually exists, then falls back to the placeholder:

```objc
// Fallback 3: Try to use Paper Interop.
if (RCTFabricInteropLayerEnabled() && [RCTLegacyViewManagerInteropComponentView isSupported:componentNameString]) { … }

// Fallback 4: use <UnimplementedView> if component doesn't exist.
```

Android's shared C++ path takes the interop branch unconditionally, so the same condition that iOS handles gracefully is fatal there.

## How to run

```bash
npm install
npx react-native run-android
```

The screen reports the runtime state before anything is mounted:

```
Fabric = true, bridgeless = true
hasViewManagerConfig(ThisNativeComponentIsNotInTheBinary) = false
```

Press **Mount the component**. The app red-boxes and the surface is destroyed.

## Actual output

```text
com.facebook.react.uimanager.IllegalViewOperationException: Can't find ViewManager
'ThisNativeComponentIsNotInTheBinary' nor 'RCTThisNativeComponentIsNotInTheBinary'
in ViewManagerRegistry, existing names are: [DebuggingOverlay, RCTSafeAreaView,
RCTModalHostView, AndroidProgressBar, AndroidHorizontalScrollView, RCTImageView,
RCTText, AndroidHorizontalScrollContentView, UnimplementedNativeView, RCTScrollView,
RCTView, AndroidDrawerLayout, AndroidSwitch, AndroidSwipeRefreshLayout,
AndroidTextInput, RCTSelectableText, VirtualView]
	at com.facebook.react.uimanager.ViewManagerRegistry.get(ViewManagerRegistry.kt:72)
	at com.facebook.react.fabric.mounting.SurfaceMountingManager.createViewUnsafe(SurfaceMountingManager.kt:610)
	at com.facebook.react.fabric.mounting.SurfaceMountingManager.preallocateView(SurfaceMountingManager.kt:1104)
	at com.facebook.react.fabric.mounting.mountitems.PreAllocateViewMountItem.execute(PreAllocateViewMountItem.kt:39)
	at com.facebook.react.fabric.mounting.MountItemDispatcher.executeOrEnqueue(MountItemDispatcher.kt:379)
	at com.facebook.react.fabric.mounting.MountItemDispatcher.dispatchMountItems(MountItemDispatcher.kt:227)
	at com.facebook.react.fabric.mounting.MountItemDispatcher.tryDispatchMountItems(MountItemDispatcher.kt:94)
```

Every name in that list is a React Native core component: this project has no third-party dependencies at all.

Note that **`UnimplementedNativeView` appears in that list of registered names.** The descriptor designed to handle an unconfigured component is loaded and available; it is simply never reached.

## Where the behaviour comes from

`ReactCommon/react/renderer/componentregistry/ComponentDescriptorRegistry.cpp`, in `ComponentDescriptorRegistry::at()`: when a component name is unknown, the interop branch assumes it is a legacy (non-Fabric) view whose ViewManager will be found on the Android side, and registers `UnstableLegacyViewManagerAutomaticComponentDescriptor` for it. The `UnimplementedNativeViewComponentDescriptor` fallback in the sibling branch — described in the same function as displaying "a View in debug mode to alert the developer that the component is not properly configured" — is only reachable when interop is off, and `ReactNativeFeatureFlags::useFabricInterop()` defaults to `true`.

Because the assumption is never validated, the mismatch first surfaces one frame later in `SurfaceMountingManager.createViewUnsafe` → `ViewManagerRegistry.get()`, which throws.

Nothing earlier in the pipeline reports it either. In `Libraries/NativeComponent/NativeComponentRegistry.js`, `get()` resolves `{native: !global.RN$Bridgeless, verify: false}`, so under bridgeless the view config comes from the static Codegen definition and the native side is never consulted; and the `verify` path returns silently in precisely the failing case (`if (nativeViewConfig == null) { // Defer to static view config if native view config is missing. return viewConfig; }`).

The information needed to tell the two situations apart is already available: `ViewManagerRegistry` exposes a non-throwing `getViewManagerIfExists`, and the same lookup is reachable from JavaScript as `UIManager.hasViewManagerConfig(name)` — which returns the correct answer in this reproducer, as the app's own output shows.

## Why this matters

On the legacy architecture this failure was reported early and clearly by `requireNativeComponent`. On the New Architecture the developer instead gets a mounting-phase exception naming an internal component they never typed, alongside a list of dozens of unrelated names, with no indication that the real problem is a stale binary.

The same crash, from the same two frames, is reported by users of react-native-screens, react-native-svg, react-native-safe-area-context and @rnmapbox/maps.
