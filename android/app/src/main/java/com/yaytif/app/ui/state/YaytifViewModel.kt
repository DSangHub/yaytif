package com.yaytif.app.ui.state

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.yaytif.app.data.local.dao.VaultAppSummary
import com.yaytif.app.data.local.entity.LocalNotificationEntity
import com.yaytif.app.data.local.entity.SponsoredAlertEntity
import com.yaytif.app.data.preferences.UserPreferences
import com.yaytif.app.data.preferences.UserPreferencesStore
import com.yaytif.app.data.remote.dto.LedgerEntryDto
import com.yaytif.app.data.remote.dto.PayoutRailDto
import com.yaytif.app.data.remote.dto.PayoutRequestDto
import com.yaytif.app.data.repository.ActiveAdSessionState
import com.yaytif.app.data.repository.AdSessionRepository
import com.yaytif.app.data.repository.LocalNotificationRepository
import com.yaytif.app.data.repository.SponsoredAlertRepository
import com.yaytif.app.data.repository.WalletRepository
import com.yaytif.app.domain.AttentionStopReason
import com.yaytif.app.domain.MarketConfig
import com.yaytif.app.domain.MoneyFormatter
import com.yaytif.app.domain.PayoutValidationResult
import com.yaytif.app.permissions.PermissionChecker
import com.yaytif.app.permissions.PermissionStatus
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.math.BigDecimal

data class WalletUiState(
    val walletBalance: BigDecimal = BigDecimal.ZERO,
    val dailyTimeEarned: BigDecimal = BigDecimal.ZERO,
    val ledgerEntries: List<LedgerEntryDto> = emptyList(),
    val payouts: List<PayoutRequestDto> = emptyList(),
    val isLoading: Boolean = false,
    val payoutFeedback: PayoutFeedback? = null
)

sealed interface PayoutFeedback {
    data object Submitted : PayoutFeedback
    data object MissingAccount : PayoutFeedback
    data object MissingDestination : PayoutFeedback
    data object InvalidAmount : PayoutFeedback
    data class BelowMinimum(val formattedMinimum: String) : PayoutFeedback
    data object InsufficientBalance : PayoutFeedback
    data class NetworkError(val message: String) : PayoutFeedback
}

enum class SessionActionError {
    ACCOUNT_REQUIRED,
    START_FAILED,
    INVALID_AFFILIATE_LINK
}

class YaytifViewModel(
    private val preferencesStore: UserPreferencesStore,
    private val sponsoredAlertRepository: SponsoredAlertRepository,
    private val adSessionRepository: AdSessionRepository,
    private val localNotificationRepository: LocalNotificationRepository,
    private val walletRepository: WalletRepository,
    private val permissionChecker: PermissionChecker,
    private val enqueueImmediateSync: (countryCode: String?, category: String?) -> Unit
) : ViewModel() {

    private val _isPreferencesLoaded = MutableStateFlow(false)
    val isPreferencesLoaded: StateFlow<Boolean> = _isPreferencesLoaded.asStateFlow()

    val preferences: StateFlow<UserPreferences> = preferencesStore.preferencesFlow
        .onEach { _isPreferencesLoaded.value = true }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000L),
            initialValue = UserPreferences()
        )

    private val _permissionStatus = MutableStateFlow(permissionChecker.checkStatus())
    val permissionStatus: StateFlow<PermissionStatus> = _permissionStatus.asStateFlow()

    fun refreshPermissions() {
        _permissionStatus.value = permissionChecker.checkStatus()
    }

    @OptIn(ExperimentalCoroutinesApi::class)
    val sponsoredAlerts: StateFlow<List<SponsoredAlertEntity>> = preferences
        .map { it.selectedCategory }
        .distinctUntilChanged()
        .flatMapLatest { category ->
            sponsoredAlertRepository.observeActiveAlerts(category)
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000L),
            initialValue = emptyList()
        )

    private val _vaultSearchQuery = MutableStateFlow("")
    val vaultSearchQuery: StateFlow<String> = _vaultSearchQuery.asStateFlow()

    private val _vaultUnreadOnly = MutableStateFlow(false)
    val vaultUnreadOnly: StateFlow<Boolean> = _vaultUnreadOnly.asStateFlow()

    private val _vaultSelectedPackage = MutableStateFlow<String?>(null)
    val vaultSelectedPackage: StateFlow<String?> = _vaultSelectedPackage.asStateFlow()

    @OptIn(ExperimentalCoroutinesApi::class)
    val localNotifications: StateFlow<List<LocalNotificationEntity>> = combine(
        _vaultSearchQuery,
        _vaultUnreadOnly,
        _vaultSelectedPackage
    ) { query, unreadOnly, selectedPackage ->
        Triple(query, unreadOnly, selectedPackage)
    }.flatMapLatest { (query, unreadOnly, selectedPackage) ->
        localNotificationRepository.observeFilteredNotifications(
            query = query,
            unreadOnly = unreadOnly,
            packageName = selectedPackage
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000L),
        initialValue = emptyList()
    )

    val vaultApps: StateFlow<List<VaultAppSummary>> = localNotificationRepository
        .observeDistinctApps()
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000L),
            initialValue = emptyList()
        )

    val activeAdSession: StateFlow<ActiveAdSessionState?> = adSessionRepository.activeSession

    val unreadVaultCount: StateFlow<Int> = localNotificationRepository
        .observeUnreadCount()
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000L),
            initialValue = 0
        )

    private val _isSyncingAlerts = MutableStateFlow(false)
    val isSyncingAlerts: StateFlow<Boolean> = _isSyncingAlerts.asStateFlow()

    private val _isStartingSession = MutableStateFlow(false)
    val isStartingSession: StateFlow<Boolean> = _isStartingSession.asStateFlow()

    private val _sessionError = MutableStateFlow<SessionActionError?>(null)
    val sessionError: StateFlow<SessionActionError?> = _sessionError.asStateFlow()

    private val _walletState = MutableStateFlow(WalletUiState())
    val walletState: StateFlow<WalletUiState> = _walletState.asStateFlow()

    fun selectCategory(category: String?) {
        viewModelScope.launch {
            preferencesStore.setSelectedCategory(category)
        }
    }

    fun triggerAlertSync() {
        val snapshot = preferences.value
        enqueueImmediateSync(snapshot.countryCode, snapshot.selectedCategory)
        viewModelScope.launch {
            _isSyncingAlerts.value = true
            runCatching {
                sponsoredAlertRepository.syncSponsoredAlerts(
                    userId = snapshot.userId,
                    countryCode = snapshot.countryCode,
                    category = snapshot.selectedCategory
                )
            }
            _isSyncingAlerts.value = false
        }
    }

    fun updateVaultSearchQuery(query: String) {
        _vaultSearchQuery.value = query
    }

    fun setVaultUnreadOnly(unreadOnly: Boolean) {
        _vaultUnreadOnly.value = unreadOnly
    }

    fun selectVaultPackage(packageName: String?) {
        _vaultSelectedPackage.value = packageName
    }

    fun startSponsoredSession(
        alert: SponsoredAlertEntity,
        onStarted: (ActiveAdSessionState) -> Unit = {}
    ) {
        val prefs = preferences.value
        val userId = prefs.userId
        if (userId.isNullOrBlank()) {
            _sessionError.value = SessionActionError.ACCOUNT_REQUIRED
            return
        }

        viewModelScope.launch {
            _isStartingSession.value = true
            _sessionError.value = null
            val result = adSessionRepository.startSession(
                userId = userId,
                alert = alert,
                currencyCode = prefs.currency
            )
            _isStartingSession.value = false
            result
                .onSuccess { started -> onStarted(started) }
                .onFailure { _sessionError.value = SessionActionError.START_FAILED }
        }
    }

    fun toggleSessionPause() {
        val current = activeAdSession.value ?: return
        adSessionRepository.setUserPaused(!current.timerState.isUserPaused)
    }

    fun setSessionAdVisible(visible: Boolean) {
        adSessionRepository.setAdVisible(visible)
    }

    fun flushActiveSession() {
        viewModelScope.launch {
            adSessionRepository.flushNow()
        }
    }

    fun endSponsoredSession() {
        viewModelScope.launch {
            adSessionRepository.endSession(AttentionStopReason.USER_DISMISSED)
        }
    }

    fun reportInvalidAffiliateLink() {
        _sessionError.value = SessionActionError.INVALID_AFFILIATE_LINK
    }

    fun clearSessionError() {
        _sessionError.value = null
    }

    fun markNotificationRead(id: Long) {
        viewModelScope.launch {
            localNotificationRepository.markAsRead(id)
        }
    }

    fun markNotificationUnread(id: Long) {
        viewModelScope.launch {
            localNotificationRepository.markAsUnread(id)
        }
    }

    fun markAllNotificationsRead() {
        viewModelScope.launch {
            localNotificationRepository.markAllAsRead()
        }
    }

    fun archiveNotification(id: Long) {
        viewModelScope.launch {
            localNotificationRepository.archive(id)
        }
    }

    fun deleteNotification(id: Long) {
        viewModelScope.launch {
            localNotificationRepository.deleteById(id)
        }
    }

    fun clearLocalVault() {
        viewModelScope.launch {
            localNotificationRepository.clearAll()
            _vaultSelectedPackage.value = null
        }
    }

    fun updateLocale(localeTag: String) {
        viewModelScope.launch {
            preferencesStore.setLocaleTag(localeTag)
        }
    }

    fun updateMarket(countryCode: String) {
        val market = MarketConfig.marketForCountry(countryCode)
        viewModelScope.launch {
            preferencesStore.setMarket(market.countryCode, market.currency)
            enqueueImmediateSync(market.countryCode, preferences.value.selectedCategory)
        }
    }

    fun toggleInterest(category: String) {
        val current = preferences.value.interests.toMutableSet()
        if (!current.add(category)) {
            current.remove(category)
        }
        viewModelScope.launch {
            preferencesStore.setInterests(current)
            val userId = preferences.value.userId
            if (!userId.isNullOrBlank()) {
                runCatching { walletRepository.syncInterests(userId, current) }
            }
        }
    }

    fun refreshWallet() {
        val userId = preferences.value.userId ?: return
        viewModelScope.launch {
            _walletState.update { it.copy(isLoading = true) }
            runCatching {
                val ledger = walletRepository.fetchWalletLedger(userId)
                val payouts = walletRepository.fetchPayouts(userId)
                _walletState.update {
                    it.copy(
                        walletBalance = ledger.walletBalance,
                        dailyTimeEarned = ledger.dailyTimeEarned,
                        ledgerEntries = ledger.entries,
                        payouts = payouts,
                        isLoading = false
                    )
                }
            }.onFailure {
                _walletState.update { it.copy(isLoading = false) }
            }
        }
    }

    fun clearPayoutFeedback() {
        _walletState.update { it.copy(payoutFeedback = null) }
    }

    fun submitPayout(rail: PayoutRailDto, destination: String, rawAmount: String) {
        val prefs = preferences.value
        val market = MarketConfig.marketForCountry(prefs.countryCode)
        val trimmedDestination = destination.trim()

        if (trimmedDestination.isEmpty()) {
            _walletState.update { it.copy(payoutFeedback = PayoutFeedback.MissingDestination) }
            return
        }

        val validation = MoneyFormatter.validatePayoutAmount(
            rawAmount = rawAmount,
            availableBalance = _walletState.value.walletBalance,
            minimumAmount = market.minimumPayoutAmount
        )

        val validatedAmount = when (validation) {
            is PayoutValidationResult.Valid -> validation.amount
            PayoutValidationResult.InvalidFormat,
            PayoutValidationResult.TooManyDecimals,
            PayoutValidationResult.MustBePositive -> {
                _walletState.update { it.copy(payoutFeedback = PayoutFeedback.InvalidAmount) }
                return
            }
            is PayoutValidationResult.BelowMinimum -> {
                val formattedMin = MoneyFormatter.formatAmount(validation.minimum, prefs.currency)
                _walletState.update { it.copy(payoutFeedback = PayoutFeedback.BelowMinimum(formattedMin)) }
                return
            }
            is PayoutValidationResult.InsufficientBalance -> {
                _walletState.update { it.copy(payoutFeedback = PayoutFeedback.InsufficientBalance) }
                return
            }
        }

        val userId = prefs.userId
        if (userId.isNullOrBlank()) {
            _walletState.update { it.copy(payoutFeedback = PayoutFeedback.MissingAccount) }
            return
        }

        viewModelScope.launch {
            _walletState.update { it.copy(isLoading = true, payoutFeedback = null) }
            runCatching {
                val created = walletRepository.requestPayout(
                    userId = userId,
                    rail = rail,
                    destination = trimmedDestination,
                    amount = validatedAmount
                )
                _walletState.update { current ->
                    current.copy(
                        walletBalance = current.walletBalance.subtract(validatedAmount).max(BigDecimal.ZERO),
                        payouts = listOf(created) + current.payouts,
                        isLoading = false,
                        payoutFeedback = PayoutFeedback.Submitted
                    )
                }
            }.onFailure { err ->
                _walletState.update {
                    it.copy(
                        isLoading = false,
                        payoutFeedback = PayoutFeedback.NetworkError(err.message ?: "Request failed")
                    )
                }
            }
        }
    }

    class Factory(
        private val preferencesStore: UserPreferencesStore,
        private val sponsoredAlertRepository: SponsoredAlertRepository,
        private val adSessionRepository: AdSessionRepository,
        private val localNotificationRepository: LocalNotificationRepository,
        private val walletRepository: WalletRepository,
        private val permissionChecker: PermissionChecker,
        private val enqueueImmediateSync: (countryCode: String?, category: String?) -> Unit
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            require(modelClass.isAssignableFrom(YaytifViewModel::class.java)) {
                "Unknown ViewModel class: ${modelClass.name}"
            }
            return YaytifViewModel(
                preferencesStore = preferencesStore,
                sponsoredAlertRepository = sponsoredAlertRepository,
                adSessionRepository = adSessionRepository,
                localNotificationRepository = localNotificationRepository,
                walletRepository = walletRepository,
                permissionChecker = permissionChecker,
                enqueueImmediateSync = enqueueImmediateSync
            ) as T
        }
    }
}
