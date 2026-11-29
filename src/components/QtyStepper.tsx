// How many: minus, a box the number can be typed into, plus. Whole numbers only.
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { COLORS } from '../theme';

export default function QtyStepper({ qty, name, onChange }: { qty: number; name: string; onChange: (qty: number) => void }) {
  const [text, setText] = useState(String(qty));
  useEffect(() => { setText(String(qty)); }, [qty]);

  const type = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 6);
    setText(digits);
    if (Number(digits) > 0) onChange(Number(digits));
  };

  return (
    <View style={s.row}>
      <TouchableOpacity style={s.btn} onPress={() => onChange(qty - 1)} accessibilityRole="button" accessibilityLabel={`One less ${name}`}>
        <Text style={s.sign}>−</Text>
      </TouchableOpacity>
      <TextInput
        style={s.input}
        value={text}
        onChangeText={type}
        // a box left empty goes back to what is in the cart; removing is done with minus
        onBlur={() => setText(String(qty))}
        keyboardType="number-pad"
        // tapping empties the box, so what is typed replaces the old number (which stays as the faint hint)
        onFocus={() => setText('')}
        placeholder={String(qty)}
        placeholderTextColor="#94A3B8"
        accessibilityLabel={`Quantity of ${name}`}
      />
      <TouchableOpacity style={s.btn} onPress={() => onChange(qty + 1)} accessibilityRole="button" accessibilityLabel={`One more ${name}`}>
        <Text style={s.sign}>+</Text>
      </TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  btn: { width: 38, height: 38, borderRadius: 10, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  sign: { fontSize: 20, lineHeight: 24, color: '#fff', fontWeight: '700' },
  input: { flex: 1, minWidth: 44, height: 38, borderWidth: 1.5, borderColor: COLORS.primary, borderRadius: 10, textAlign: 'center', fontSize: 16, fontWeight: '800', color: '#0F172A', backgroundColor: '#fff', paddingVertical: 0 },
});
