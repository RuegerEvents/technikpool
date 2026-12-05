import '../api/generated/export.dart';
import '../cable_colors.dart';
import 'generated/app_localizations.dart';

/// Labels for the enum-ish values the API returns. Kept apart from the UI copy
/// because these name *server* vocabulary: the value travelling over the wire
/// stays `CHECKED_OUT` in every language, and only its display name moves.
class Labels {
  const Labels._();

  static String assetStatus(S l10n, AssetStatus status) => switch (status) {
    AssetStatus.available => l10n.statusAvailable,
    AssetStatus.unavailable => l10n.statusUnavailable,
    AssetStatus.maintenance => l10n.statusMaintenance,
    AssetStatus.broken => l10n.statusBroken,
    AssetStatus.sold => l10n.statusSold,
    AssetStatus.decommissioned => l10n.statusDecommissioned,
    _ => status.name,
  };

  /// AssetTransaction.action is free text on the server, so an unknown value
  /// falls through to the raw string rather than being hidden. An action we
  /// have no translation for is still worth showing.
  ///
  /// The cases below are every `type` in the web's `TransactionData` union
  /// (apps/web/src/lib/types/asset-transaction.ts). That union is the list to
  /// check against when one is added there — a missing case is not an error on
  /// either side, it just surfaces as a raw `ADDED_TO_PRODUCTION` in the
  /// history, which is how this drifted in the first place.
  static String transactionAction(S l10n, String action) => switch (action) {
    'CREATED' => l10n.actionCreated,
    'CHECKED_OUT' => l10n.actionCheckedOut,
    'CHECKOUT_UNDONE' => l10n.actionCheckoutUndone,
    'RETURNED' => l10n.actionReturned,
    'LOCATION_ASSIGNED' => l10n.actionLocationAssigned,
    'UPDATED' => l10n.actionUpdated,
    'REQUESTED' => l10n.actionRequested,
    'ADDED_TO_PRODUCTION' => l10n.actionAddedToProduction,
    'APPROVED' => l10n.actionApproved,
    'DECLINED' => l10n.actionDeclined,
    'APPROVAL_WITHDRAWN' => l10n.actionApprovalWithdrawn,
    'BOOKING_CANCELLED' => l10n.actionBookingCancelled,
    'BOOKING_REPLACED' => l10n.actionBookingReplaced,
    'SWAPPED' => l10n.actionSwapped,
    'KIT_REPLACED' => l10n.actionKitReplaced,
    'ACCESSORY_ATTACHED' => l10n.actionAccessoryAttached,
    'ACCESSORY_DETACHED' => l10n.actionAccessoryDetached,
    'BUNDLE_JOINED' => l10n.actionBundleJoined,
    'BUNDLE_LEFT' => l10n.actionBundleLeft,
    'CREDENTIALS_SET' => l10n.actionCredentialsSet,
    'CREDENTIALS_REMOVED' => l10n.actionCredentialsRemoved,
    'CREDENTIALS_REVEALED' => l10n.actionCredentialsRevealed,
    'STOCKTAKE_COUNTED' => l10n.actionStocktakeCounted,
    'CASE_CHECKED' => l10n.actionCaseChecked,
    'PRODUCTION_CHECKED' => l10n.actionProductionChecked,
    'HANDOVER_RECEIVED' => l10n.actionHandoverReceived,
    'RETURN_REPORTED' => l10n.actionReturnReported,
    'INSPECTED' => l10n.actionInspected,
    'INSPECTION_DELETED' => l10n.actionInspectionDeleted,
    // Not in that union today; kept because the server owns the vocabulary
    // and these cost nothing until it writes them.
    'DELETED' => l10n.actionDeleted,
    _ => action,
  };

  static String documentKind(S l10n, ProductDocumentKind kind) => switch (kind) {
    ProductDocumentKind.manual => l10n.documentManual,
    ProductDocumentKind.datasheet => l10n.documentDatasheet,
    _ => l10n.documentOther,
  };

  static String scanAction(S l10n, ScanResultAction action) => switch (action) {
    ScanResultAction.locationAssigned => l10n.actionLocationAssigned,
    ScanResultAction.checkedOut => l10n.actionCheckedOut,
    _ => action.name,
  };

  /// Why a stocktake scan was not on the list. A plain string on the wire (see
  /// StocktakeItem.unexpectedReason), so an unknown one falls through as-is.
  static String unexpectedReason(S l10n, String? reason) => switch (reason) {
    'other_org' => l10n.reasonOtherOrg,
    'retired' => l10n.reasonRetired,
    'other_location' => l10n.reasonOtherLocation,
    'out_of_scope' => l10n.reasonOutOfScope,
    null => l10n.stocktakeUnexpected,
    _ => reason,
  };

  /// A cable colour's name. A palette key is server vocabulary like a status
  /// (`red` on the wire, "rot" on screen); one this client doesn't know yet
  /// falls through as-is. An org's own colour brings its own name.
  static String cableColor(S l10n, CableColor color) => switch (color.paletteKey) {
    'red' => l10n.cableColorRed,
    'blue' => l10n.cableColorBlue,
    'green' => l10n.cableColorGreen,
    'yellow' => l10n.cableColorYellow,
    'white' => l10n.cableColorWhite,
    'black' => l10n.cableColorBlack,
    'orange' => l10n.cableColorOrange,
    'brown' => l10n.cableColorBrown,
    'grey' => l10n.cableColorGrey,
    'violet' => l10n.cableColorViolet,
    'pink' => l10n.cableColorPink,
    'turquoise' => l10n.cableColorTurquoise,
    final String key => key,
    null => color.customName ?? '—',
  };
}
