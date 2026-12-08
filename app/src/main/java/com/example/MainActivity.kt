package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.game.ui.BarkitectScreen
import com.example.game.viewmodel.BarkitectViewModel
import com.example.ui.theme.BarkitectTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            BarkitectTheme {
                val vm: BarkitectViewModel = viewModel()
                BarkitectScreen(viewModel = vm)
            }
        }
    }
}
