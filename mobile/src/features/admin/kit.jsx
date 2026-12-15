// Small building blocks for the admin screens (ports of admin.css and the
// app's `pm-table`). Kept here because src/ui has no table.
import { Alert as RNAlert, Platform, ScrollView, View } from 'react-native'
import { border, fonts, text, useTheme } from '../../theme'
import { T } from '../../ui'

/** `.pm-admin-mono` */
export const mono = {
  fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  fontSize: text.xs,
}

/**
 * `pm-table` inside `pm-table-wrap`: a horizontally scrollable table.
 * columns: [{ key, label, width, render?(row) }]. `label` may be empty.
 */
export function Table({ columns, rows, rowKey }) {
  const { c } = useTheme()
  const cell = { paddingVertical: 8, paddingHorizontal: 10, borderBottomWidth: 1, borderColor: c.outlineSoft }
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ flexGrow: 1 }}>
      <View style={{ minWidth: '100%' }}>
        <View style={{ flexDirection: 'row' }} accessibilityRole="header">
          {columns.map((col) => (
            <View key={col.key} style={[cell, { width: col.width }]}>
              <T style={{ fontFamily: fonts.bodyBlack, fontSize: text.xs, letterSpacing: text.xs * 0.04, textTransform: 'uppercase', color: c.textMuted }}>
                {col.label}
              </T>
            </View>
          ))}
        </View>
        {rows.map((r, i) => (
          <View key={rowKey ? rowKey(r) : i} style={{ flexDirection: 'row' }}>
            {columns.map((col) => (
              <View key={col.key} style={[cell, { width: col.width }]}>
                {col.render ? col.render(r) : <T v="bodySm">{r[col.key] ?? ''}</T>}
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  )
}

/** `.pm-admin-controls`: wrapping row, children at least 180 wide, aligned to the bottom. */
export function Controls({ children, style }) {
  return <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end' }, style]}>{children}</View>
}

/** One flexible cell of `Controls` (`flex: 1 1 180px`). */
export function Grow({ children, style }) {
  return <View style={[{ flexGrow: 1, flexShrink: 1, flexBasis: 180 }, style]}>{children}</View>
}

/** `.pm-admin-sub`: dashed rule above a sub-section. */
export function Sub({ children, gap = 16 }) {
  const { c } = useTheme()
  return <View style={{ gap, borderTopWidth: border.thin, borderStyle: 'dashed', borderColor: c.outlineSoft, paddingTop: 12 }}>{children}</View>
}

/** A bulleted list item. */
export function Bullet({ children }) {
  return (
    <View style={{ flexDirection: 'row', gap: 8, paddingLeft: 4 }}>
      <T>•</T>
      <T style={{ flex: 1 }}>{children}</T>
    </View>
  )
}

/** `window.confirm` → `Alert.alert`, as a promise. */
export function confirm(title, message, okLabel = 'OK', destructive = false) {
  return new Promise((resolve) => {
    RNAlert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: okLabel, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    )
  })
}
