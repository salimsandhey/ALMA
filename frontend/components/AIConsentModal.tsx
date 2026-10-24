import React from 'react'
import { View, Text, TouchableOpacity, StyleSheet, Modal, ScrollView } from 'react-native'
import { useRouter } from 'expo-router'
import { NAVY, GOLD } from '../constants/colors'

export default function AIConsentModal({ onAgree }: { onAgree: () => void }) {
  const router = useRouter()

  return (
    <Modal visible animationType="fade" transparent onRequestClose={() => {}}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.emoji}>🤖</Text>
          <Text style={styles.title}>ALMA Uses AI to Coach You</Text>
          <ScrollView style={styles.bodyScroll} showsVerticalScrollIndicator={false}>
            <Text style={styles.body}>
              ALMA's coaching, daily greetings, grammar checks, and pronunciation
              feedback are powered by Google's Gemini AI service.
            </Text>
            <Text style={styles.body}>
              To provide this feedback, the messages you type or say, and short
              recordings of your speech, are sent to Google for processing. This
              data is used only to generate your English-practice feedback and is
              not sold or used for advertising.
            </Text>
            <Text style={styles.body}>
              You can review what's collected and how it's used in our{' '}
              <Text style={styles.link} onPress={() => router.push('/terms-privacy?tab=privacy')}>
                Privacy Policy
              </Text>
              .
            </Text>
          </ScrollView>
          <TouchableOpacity style={styles.agreeBtn} onPress={onAgree} activeOpacity={0.85}>
            <Text style={styles.agreeBtnText}>I Agree & Continue</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  emoji: { fontSize: 40, marginBottom: 8 },
  title: { fontSize: 18, fontWeight: '800', color: NAVY, textAlign: 'center', marginBottom: 12 },
  bodyScroll: { alignSelf: 'stretch', marginBottom: 16 },
  body: { fontSize: 13.5, lineHeight: 20, color: '#374151', marginBottom: 10 },
  link: { color: GOLD, fontWeight: '700', textDecorationLine: 'underline' },
  agreeBtn: {
    alignSelf: 'stretch',
    backgroundColor: NAVY,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  agreeBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
})
