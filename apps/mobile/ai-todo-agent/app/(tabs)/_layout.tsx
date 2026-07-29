import { Tabs } from 'expo-router';
import React from 'react';

import { HapticTab } from '@/components/haptic-tab';
import { IconSymbol } from '@/components/ui/icon-symbol';
export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        sceneStyle: {
          backgroundColor: '#111217',
        },
        tabBarActiveTintColor: '#9D91FF',
        tabBarInactiveTintColor: '#777985',
        tabBarStyle: {
          backgroundColor: '#17181D',
          borderTopColor: '#2A2B32',
        },
        headerShown: false,
        tabBarButton: HapticTab,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: '助手',
          tabBarIcon: ({ color }) => <IconSymbol size={25} name="sparkles" color={color} />,
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: '待办',
          tabBarIcon: ({ color }) => <IconSymbol size={25} name="checklist" color={color} />,
        }}
      />
    </Tabs>
  );
}
