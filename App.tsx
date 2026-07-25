import React, { useState } from 'react';
import {
  Button,
  type HostComponent,
  NativeComponentRegistry,
  StyleSheet,
  Text,
  UIManager,
  View,
  type ViewProps,
} from 'react-native';

const COMPONENT_NAME = 'ThisNativeComponentIsNotInTheBinary';

const STYLE_ATTRIBUTES: Record<string, true> = {
  height: true,
  backgroundColor: true,
};

const MissingNativeComponent: HostComponent<ViewProps> =
  NativeComponentRegistry.get<ViewProps>(COMPONENT_NAME, () => ({
    uiViewClassName: COMPONENT_NAME,
    bubblingEventTypes: {},
    directEventTypes: {},
    validAttributes: { style: STYLE_ATTRIBUTES },
  }));

// Runtime flags React Native sets on the global object.
const runtime = globalThis as unknown as {
  nativeFabricUIManager?: unknown;
  RN$Bridgeless?: boolean;
};

function App() {
  const [mount, setMount] = useState(false);

  const registeredNatively =
    UIManager.hasViewManagerConfig?.(COMPONENT_NAME) ?? false;

  return (
    <View style={styles.container}>
      <Text style={styles.text}>
        Fabric = {String(runtime.nativeFabricUIManager != null)}, bridgeless ={' '}
        {String(runtime.RN$Bridgeless === true)}
      </Text>
      <Text style={styles.text}>
        hasViewManagerConfig({COMPONENT_NAME}) = {String(registeredNatively)}
      </Text>
      <Text style={styles.text}>
        Expected when mounting: UnimplementedNativeView placeholder.{'\n'}
        Actual: fatal IllegalViewOperationException from ViewManagerRegistry.
      </Text>
      <Button title="Mount the component" onPress={() => setMount(true)} />
      {mount ? <MissingNativeComponent style={styles.box} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 64,
    gap: 16,
    backgroundColor: 'white',
  },
  text: { fontSize: 14, color: 'black' },
  box: { height: 40, backgroundColor: 'tomato' },
});

export default App;
