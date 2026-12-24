package com.alphaatlas.desktop

import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private val localNetworkPermission = "android.permission.ACCESS_LOCAL_NETWORK"

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT < 37 || applicationInfo.targetSdkVersion < 37) return
    val preferences = getSharedPreferences("atlas_permissions", MODE_PRIVATE)
    if (checkSelfPermission(localNetworkPermission) == PackageManager.PERMISSION_GRANTED ||
        preferences.getBoolean("local_network_requested", false)) return

    preferences.edit().putBoolean("local_network_requested", true).apply()
    requestPermissions(arrayOf(localNetworkPermission), 37)
  }
}
