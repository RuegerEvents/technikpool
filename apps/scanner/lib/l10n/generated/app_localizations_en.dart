// ignore: unused_import
import 'package:intl/intl.dart' as intl;

import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class SEn extends S {
  SEn([String locale = 'en']) : super(locale);

  @override
  String get appTitle => 'Technikpool Scanner';

  @override
  String get connectTitle => 'Connect to Technikpool';

  @override
  String get serverAddress => 'Server address';

  @override
  String get serverAddressHint => 'https://technikpool.example.com';

  @override
  String get scanServerQr =>
      'Scan the QR code on the \"Tools › Scanners\" page, or type the address in by hand.';

  @override
  String notAServerCode(String code) {
    return '\"$code\" is not a server address. Asset tags are scanned after connecting — or in the demo.';
  }

  @override
  String get continueLabel => 'Continue';

  @override
  String get codeInstructions =>
      'Enter this code under \"Tools › Scanners\" in your browser:';

  @override
  String get waitingForApproval => 'Waiting for approval…';

  @override
  String get codeExpired => 'The code has expired. Please start over.';

  @override
  String get accessDenied => 'The request was denied.';

  @override
  String get startOver => 'Start over';

  @override
  String get signInWithPassword => 'Sign in with a password instead';

  @override
  String get useDeviceCode => 'Connect with a code instead';

  @override
  String get email => 'Email';

  @override
  String get password => 'Password';

  @override
  String get signIn => 'Sign in';

  @override
  String get location => 'Location';

  @override
  String get production => 'Production';

  @override
  String get startSession => 'Start session';

  @override
  String get search => 'Search';

  @override
  String get noResults => 'No matches';

  @override
  String get scanNow => 'Ready — pull the trigger';

  @override
  String get scansLabel => 'Scans';

  @override
  String get okLabel => 'OK';

  @override
  String get errorLabel => 'Errors';

  @override
  String get sessionEmpty => 'Nothing scanned yet.';

  @override
  String get serialNumber => 'Serial number';

  @override
  String get status => 'Status';

  @override
  String get currentLocation => 'Current location';

  @override
  String get ways => 'Ways';

  @override
  String get connectors => 'Connectors';

  @override
  String get cableLength => 'Length';

  @override
  String get cableColor => 'Colour code';

  @override
  String get cableColors => 'Cable colours';

  @override
  String get cableColorsHint => 'Which tape colour marks which cable length';

  @override
  String get cableColorsEmpty =>
      'No organization marks its cables with colours yet.';

  @override
  String get cableColorsOtherOrg => 'Another organization';

  @override
  String cableColorUpTo(String length) {
    return 'up to $length';
  }

  @override
  String cableColorRange(String from, String to) {
    return 'over $from up to $to';
  }

  @override
  String cableColorsLonger(String length) {
    return 'Longer than $length: no colour';
  }

  @override
  String get cableColorRed => 'red';

  @override
  String get cableColorBlue => 'blue';

  @override
  String get cableColorGreen => 'green';

  @override
  String get cableColorYellow => 'yellow';

  @override
  String get cableColorWhite => 'white';

  @override
  String get cableColorBlack => 'black';

  @override
  String get cableColorOrange => 'orange';

  @override
  String get cableColorBrown => 'brown';

  @override
  String get cableColorGrey => 'grey';

  @override
  String get cableColorViolet => 'violet';

  @override
  String get cableColorPink => 'pink';

  @override
  String get cableColorTurquoise => 'turquoise';

  @override
  String get checkedOutTo => 'Checked out to';

  @override
  String get history => 'History';

  @override
  String get scanTones => 'Scan sounds';

  @override
  String get scanTonesHint =>
      'Pling: done. Two low tones: already done. Three rising tones: look at the screen. Two falling tones: that did not work.';

  @override
  String get documents => 'PDFs';

  @override
  String get documentManual => 'Manual';

  @override
  String get documentDatasheet => 'Datasheet';

  @override
  String get documentOther => 'Document';

  @override
  String get inventory => 'Inventory';

  @override
  String get filterByLocation => 'Location';

  @override
  String get filterByCategory => 'Category';

  @override
  String get inventoryShow => 'Show';

  @override
  String get inventoryHere => 'Here';

  @override
  String get inventoryOut => 'Out';

  @override
  String inventoryAwayOn(String production) {
    return 'Out · $production';
  }

  @override
  String inventoryOutCount(int count) {
    return '$count out';
  }

  @override
  String inventoryKitPartlyOut(int out, int total) {
    return '$out of $total out';
  }

  @override
  String get all => 'All';

  @override
  String get loadMore => 'Load more';

  @override
  String get settings => 'Settings';

  @override
  String get connectedAs => 'Signed in as';

  @override
  String get server => 'Server';

  @override
  String get disconnect => 'Disconnect';

  @override
  String get scannerConfig => 'Scanner configuration';

  @override
  String get broadcastActions => 'Broadcast actions';

  @override
  String get extraKeys => 'Extra keys';

  @override
  String get configHint =>
      'Comma-separated. Diagnostics will tell you the right values for this device.';

  @override
  String get save => 'Save';

  @override
  String get saved => 'Saved';

  @override
  String get diagnostics => 'Diagnostics';

  @override
  String get diagnosticsHint =>
      'Pull the trigger. Every broadcast received shows up here with all its extras.';

  @override
  String get diagnosticsEmpty => 'Nothing received yet.';

  @override
  String get whatsNew => 'What\'s new';

  @override
  String get legal => 'Legal';

  @override
  String get imprint => 'Imprint';

  @override
  String get privacyPolicy => 'Privacy policy';

  @override
  String get termsOfUse => 'Terms of use';

  @override
  String get appPrivacyPolicy => 'Privacy policy of this app';

  @override
  String get appPrivacyPolicyHint =>
      'The app itself collects nothing. What the server keeps is its operator\'s business.';

  @override
  String get linkOpenFailed => 'Could not open the link.';

  @override
  String versionLabel(String version) {
    return 'Version $version';
  }

  @override
  String whatsNewIn(String version) {
    return 'What\'s new in $version';
  }

  @override
  String get dismiss => 'Dismiss';

  @override
  String get useThisPair => 'Use these values';

  @override
  String get language => 'Language';

  @override
  String get languageSystem => 'System language';

  @override
  String get scanInput => 'Scan input';

  @override
  String get scanWithCamera => 'Scan with camera';

  @override
  String get cameraHint => 'Hold the label inside the frame.';

  @override
  String get cameraDenied =>
      'No camera access. Allow it in system settings and try again.';

  @override
  String get cameraUnsupported => 'This device has no usable camera.';

  @override
  String get cameraFailed => 'The camera could not be started.';

  @override
  String get torch => 'Light';

  @override
  String get scanModeAuto => 'Automatic';

  @override
  String get scanModeAutoHint =>
      'The hardware trigger on known scanner models, and on any device once it delivers a scan — otherwise the camera.';

  @override
  String get scanModeHardware => 'Hardware trigger';

  @override
  String get scanModeHardwareHint => 'Only the device\'s built-in scan engine.';

  @override
  String get scanModeCamera => 'Camera';

  @override
  String get scanModeCameraHint =>
      'Only the camera. For phones with no scan engine.';

  @override
  String get hardwareDetected => 'Hardware scanner detected';

  @override
  String get hardwareNotDetected => 'No hardware scan received yet';

  @override
  String get knownPdaModel => 'Known scanner model';

  @override
  String get scanQrWithCamera => 'Scan QR code with camera';

  @override
  String get statusAvailable => 'Available';

  @override
  String get statusUnavailable => 'Unavailable';

  @override
  String get statusMaintenance => 'In maintenance';

  @override
  String get statusBroken => 'Broken';

  @override
  String get statusSold => 'Sold';

  @override
  String get demoStart => 'Explore the demo';

  @override
  String get demoExplainer =>
      'No server to hand? The demo runs a small warehouse on this device — nothing is sent anywhere.';

  @override
  String get demoBannerText =>
      'Demo mode — sample data, stored on this device only.';

  @override
  String get demoLeave => 'Leave demo';

  @override
  String demoTagHint(String tag) {
    return 'Try tag $tag: type it and press search to open the unit';
  }

  @override
  String get statusDecommissioned => 'Decommissioned';

  @override
  String get actionCreated => 'Created';

  @override
  String get actionCheckedOut => 'Checked out';

  @override
  String get actionReturned => 'Returned';

  @override
  String get actionLocationAssigned => 'Put away';

  @override
  String get actionUpdated => 'Updated';

  @override
  String get actionRequested => 'Requested';

  @override
  String get actionAddedToProduction => 'Added to production';

  @override
  String get actionApproved => 'Approved';

  @override
  String get actionDeclined => 'Declined';

  @override
  String get actionApprovalWithdrawn => 'Approval withdrawn';

  @override
  String get actionBookingCancelled => 'Released';

  @override
  String get actionBookingReplaced => 'Swapped for another unit';

  @override
  String get actionAccessoryAttached => 'Accessory attached';

  @override
  String get actionAccessoryDetached => 'Accessory detached';

  @override
  String get actionBundleJoined => 'Put in bundle';

  @override
  String get actionBundleLeft => 'Taken out of bundle';

  @override
  String get actionCredentialsSet => 'Credentials saved';

  @override
  String get actionCredentialsRemoved => 'Credentials removed';

  @override
  String get actionCredentialsRevealed => 'Credentials viewed';

  @override
  String get actionDeleted => 'Deleted';

  @override
  String get actionInspected => 'Inspected';

  @override
  String get retry => 'Try again';

  @override
  String get manualEntry => 'Enter label or serial number by hand';

  @override
  String get reset => 'Reset';

  @override
  String returnedFrom(String names) {
    return 'returned from $names';
  }

  @override
  String get errorAssetNotFound => 'This label is unknown.';

  @override
  String get errorSerialAmbiguous =>
      'Several devices share this serial number. Scan the asset tag instead.';

  @override
  String get errorForbidden => 'No access to this item.';

  @override
  String get errorWrongOrganization =>
      'That location belongs to a different organisation.';

  @override
  String get errorAssetRetired =>
      'This device has been sold or decommissioned and can no longer be booked.';

  @override
  String get errorAssetUnavailable =>
      'This device is marked unavailable and cannot be checked out.';

  @override
  String get errorProductionCancelled =>
      'This production has been cancelled. Nothing can be checked out to it.';

  @override
  String get errorUnauthorized =>
      'The session has expired. Please connect again.';

  @override
  String get errorInvalidRequest => 'Invalid request.';

  @override
  String get errorInvalidLimit => 'Invalid page size.';

  @override
  String get errorNetwork => 'Server unreachable.';

  @override
  String get errorInternal => 'Server error.';

  @override
  String get errorNoToken => 'The server returned no session token.';

  @override
  String get cancel => 'Cancel';

  @override
  String get stocktake => 'Stocktake';

  @override
  String get stocktakeNew => 'New stocktake';

  @override
  String get stocktakeNone => 'No stocktake is open.';

  @override
  String stocktakeProgress(int found, int expected) {
    return '$found of $expected counted';
  }

  @override
  String stocktakeOutCount(int count) {
    return '$count out on jobs';
  }

  @override
  String stocktakeUnexpectedCount(int count) {
    return '$count unexpected';
  }

  @override
  String get stocktakeWhereAreYou => 'Where are you counting?';

  @override
  String get stocktakeOrganization => 'Organization';

  @override
  String get stocktakeLocations => 'Locations';

  @override
  String get stocktakeCategories => 'Categories';

  @override
  String get stocktakeNoneMeansAll => 'None selected means all.';

  @override
  String get stocktakeName => 'Name';

  @override
  String stocktakeDefaultName(String date) {
    return 'Stocktake $date';
  }

  @override
  String stocktakePreview(int units, int loose, int out) {
    return '$units units to scan · $loose loose units to count · $out out on jobs';
  }

  @override
  String stocktakeOverlap(String name, int count) {
    return 'Overlaps with open stocktake $name ($count units)';
  }

  @override
  String get stocktakeStart => 'Start stocktake';

  @override
  String get stocktakeNoOrgs =>
      'Starting a stocktake needs at least the MEMBER role in an organization.';

  @override
  String get stocktakeTabOpen => 'Open here';

  @override
  String get stocktakeFound => 'Counted';

  @override
  String get stocktakeUnexpected => 'Not on the list';

  @override
  String stocktakeAlready(String name) {
    return 'Already counted by $name';
  }

  @override
  String stocktakeWasOut(String name) {
    return 'checked out to $name';
  }

  @override
  String stocktakeBundle(String name) {
    return 'Bundle $name';
  }

  @override
  String get stocktakeConfirmAccessories => 'Is everything with it?';

  @override
  String get stocktakeConfirmBundle => 'Is everything in it?';

  @override
  String groupBelongsWith(String name) {
    return 'Belongs with $name';
  }

  @override
  String get groupOnlyThis => 'Only this one';

  @override
  String get groupBookHint =>
      'Only the scanned unit was booked. Book the rest along?';

  @override
  String groupBook(int count) {
    return 'Book $count more';
  }

  @override
  String groupBooked(int count) {
    return '$count more booked';
  }

  @override
  String get groupAlreadyThere => 'already there';

  @override
  String get stocktakeGroupHint =>
      'The scanned unit is counted. Count the rest too? Uncheck whatever is missing.';

  @override
  String get stocktakeConfirmHint => 'Uncheck whatever is missing.';

  @override
  String get stocktakeConfirm => 'Confirm';

  @override
  String stocktakeConfirmed(int count) {
    return '$count confirmed';
  }

  @override
  String stocktakeCountedBy(String name) {
    return 'counted by $name';
  }

  @override
  String get stocktakeNothingOpenHere => 'Nothing left to find here.';

  @override
  String get stocktakeLoose => 'Count instead of scan';

  @override
  String stocktakeLooseLine(int expected, int counted) {
    return '$expected expected here · $counted counted in total';
  }

  @override
  String get stocktakeYourCount => 'Your count here';

  @override
  String get stocktakePlusOne => 'One more';

  @override
  String get stocktakeMinusOne => 'One less';

  @override
  String get stocktakeNoMatch => 'Nothing open here matches.';

  @override
  String get stocktakeTickHint => 'Tap to count by hand';

  @override
  String get stocktakeManualTicked => 'Counted by hand';

  @override
  String get stocktakeUndo => 'Take back count';

  @override
  String get stocktakeUnticked => 'Count taken back';

  @override
  String get stocktakeNote => 'Note';

  @override
  String get stocktakeNeedsAttention => 'Needs attention';

  @override
  String get stocktakeEditNote => 'Note and condition';

  @override
  String get stocktakeClose => 'Close stocktake';

  @override
  String stocktakeCloseConfirm(int count) {
    return '$count units not counted yet will be marked missing. This cannot be undone.';
  }

  @override
  String get stocktakeClosed =>
      'Stocktake closed. Corrections, such as marking missing units or moving found ones, are applied on the report in the web app.';

  @override
  String get stocktakeChangeLocation => 'Change location';

  @override
  String get reasonOtherOrg => 'Belongs to another organization';

  @override
  String get reasonRetired => 'Sold or decommissioned';

  @override
  String get reasonOtherLocation => 'Assigned to another location';

  @override
  String get reasonOutOfScope => 'Not part of this stocktake';

  @override
  String get actionStocktakeCounted => 'Stocktake';

  @override
  String get productModeTag => 'Tag units';

  @override
  String get productModeRegister => 'Register new';

  @override
  String get productNotInterchangeable => 'Not interchangeable';

  @override
  String get productNotInterchangeableHint =>
      'Not interchangeable: its units are never swapped for one another when handing out or checking a case.';

  @override
  String get productNotInterchangeableOn =>
      'Marked not interchangeable — its units keep their places.';

  @override
  String get productNotInterchangeableOff =>
      'Interchangeable again — a unit at hand may take another\'s place.';

  @override
  String get productTagHint =>
      'Scan a sticker: it goes to the unit you tapped, or else to the next one without a tag.';

  @override
  String get productNoUntagged => 'Every unit already has a tag.';

  @override
  String get productUntagged => 'No tag';

  @override
  String get productNextScan => 'next scan';

  @override
  String productTagged(String tag, String unit) {
    return '$tag given to $unit';
  }

  @override
  String productRegistered(String tag) {
    return '$tag registered';
  }

  @override
  String productUnitCount(int total, int untagged) {
    return '$total units · $untagged without a tag';
  }

  @override
  String get errorAssetTagInUse => 'This sticker is already on another unit.';

  @override
  String get errorAssetTagPrefixMismatch =>
      'This sticker belongs to another organization — its prefix doesn\'t match.';

  @override
  String get errorAssetAlreadyTagged =>
      'This unit already has a tag. Change it on the web.';

  @override
  String get errorStocktakeNotFound => 'This stocktake no longer exists.';

  @override
  String get errorStocktakeClosed => 'This stocktake is closed.';

  @override
  String get errorStocktakeNotClosed => 'Close the stocktake first.';

  @override
  String get errorStocktakeEmpty => 'Nothing matches this selection.';

  @override
  String get errorStocktakeNotYourTick =>
      'Only whoever counted a unit can change it.';

  @override
  String get errorStocktakeNotFoundYet => 'This unit has not been counted yet.';

  @override
  String get errorStocktakeProductNotCounted =>
      'This product is not counted in this stocktake.';

  @override
  String get errorStocktakeCountChanged =>
      'Your count here was changed on another device in the meantime. It shows the current number now — count on from there.';

  @override
  String get errorStocktakeActionApplied =>
      'This correction has already been applied.';

  @override
  String get errorNotACase =>
      'This unit is neither in a kit nor has accessories, so there is no case to check.';

  @override
  String get actionCaseChecked => 'Case checked';

  @override
  String get caseCheck => 'Check a case';

  @override
  String get caseCheckScanCase =>
      'Scan the case: the kit\'s tag, or any unit in it.';

  @override
  String caseCheckProgress(int found, int expected) {
    return '$found of $expected there';
  }

  @override
  String caseCheckOutTo(String name) {
    return 'Checked out to $name';
  }

  @override
  String caseCheckLast(String date, String user, int found, int expected) {
    return 'Last checked $date by $user: $found of $expected there';
  }

  @override
  String get caseCheckNever => 'Never checked before';

  @override
  String get caseCheckShortOfType => 'Other cases of this kit hold more:';

  @override
  String caseCheckAwayOn(String name) {
    return 'Out on $name';
  }

  @override
  String get caseCheckForeign => 'Not part of this case';

  @override
  String get caseCheckUnknownCode => 'Unknown code';

  @override
  String get caseCheckItself => 'That is the case itself';

  @override
  String get caseCheckAlready => 'Already ticked';

  @override
  String get caseCheckFound => 'Found';

  @override
  String get caseCheckNoTag => 'No tag: tick by hand';

  @override
  String caseCheckMissingCount(int count) {
    return '$count missing';
  }

  @override
  String caseCheckAwayCount(int count) {
    return '$count out on other jobs';
  }

  @override
  String get caseCheckComplete => 'Everything is there';

  @override
  String get caseCheckFinish => 'Finish and save';

  @override
  String get caseCheckSaved =>
      'Saved to the history of every unit in the case.';

  @override
  String get caseCheckNext => 'Next case';

  @override
  String get caseCheckNotSaved =>
      'You can check this case, but saving it needs the Member role.';

  @override
  String caseCheckDemoHint(String tag) {
    return 'Try the cable case\'s tag $tag';
  }

  @override
  String get errorNotApproved =>
      'This unit is not booked and approved on that production — only the production\'s own organization can add it.';

  @override
  String get errorCheckClosed =>
      'This check is already closed. Start a new one.';

  @override
  String get errorTickNotYours =>
      'Only whoever ticked a unit can take the tick back.';

  @override
  String get errorReceiptForbidden =>
      'Only the production\'s own organization or its crew can confirm a handover.';

  @override
  String get actionProductionChecked => 'Checked on a production';

  @override
  String get actionHandoverReceived => 'Receipt confirmed';

  @override
  String get actionReturnReported => 'Reported returned';

  @override
  String get productionCheck => 'Check';

  @override
  String get productionCheckLenderOnly => 'only your units';

  @override
  String get productionCheckEverything => 'Everything on the production';

  @override
  String productionCheckUnitsOf(String org) {
    return 'Only the units of $org';
  }

  @override
  String get productionCheckFound => 'Found';

  @override
  String productionCheckFoundBy(String name) {
    return 'Found by $name';
  }

  @override
  String get productionCheckAlready => 'Already ticked';

  @override
  String get productionCheckNotOnList => 'Not on this list';

  @override
  String productionCheckWithAccessories(String name, int count) {
    return '$name (+$count accessories)';
  }

  @override
  String get productionCheckNotOut => 'Not out yet';

  @override
  String get productionCheckReceiptOpen => 'Receipt open';

  @override
  String get productionCheckReceived => 'Received';

  @override
  String get productionCheckReturnReported => 'Return reported';

  @override
  String productionCheckLentBy(String org) {
    return 'from $org';
  }

  @override
  String get productionCheckEmpty =>
      'Nothing is booked for this production yet.';

  @override
  String get productionCheckTickAll => 'Tick all';

  @override
  String get productionCheckFinish => 'Finish and save';

  @override
  String productionCheckSaved(int found, int missing) {
    return 'Check saved: $found found, $missing missing.';
  }

  @override
  String productionCheckConfirmReceipt(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Confirm receipt of $count units',
      one: 'Confirm receipt of 1 unit',
    );
    return '$_temp0';
  }

  @override
  String productionCheckReportReturn(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Report $count units returned',
      one: 'Report 1 unit returned',
    );
    return '$_temp0';
  }

  @override
  String productionCheckReceiptDone(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Receipt confirmed for $count units',
      one: 'Receipt confirmed for 1 unit',
    );
    return '$_temp0';
  }

  @override
  String productionCheckReturnDone(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count units reported returned',
      one: '1 unit reported returned',
    );
    return '$_temp0';
  }

  @override
  String get productionCheckLentHint =>
      'Applies to the ticked units other organizations lent to this production.';

  @override
  String get productionCheckClosed => 'This check is closed.';

  @override
  String productionCheckLentBySection(String org) {
    return 'Lent by $org';
  }

  @override
  String get productionCheckNoLocation => 'No location';

  @override
  String get productionCheckTickSection => 'Tick section';

  @override
  String get productionActionBook => 'Check out';

  @override
  String get productionActionBookHint =>
      'Scan, tick or count what goes out. Each tick checks the unit out at once.';

  @override
  String get productionActionCheckHint =>
      'Tick what is there against its list. Changes nothing.';

  @override
  String get productionActionReturn => 'Take back';

  @override
  String get productionActionReturnHint =>
      'Scan, tick or count what comes back. Each tick puts the unit back on its own shelf.';

  @override
  String get listCountedLine => 'No tag · counted';

  @override
  String countOverMax(int max) {
    return 'At most $max — that is how many are on the list.';
  }

  @override
  String accessoryDialogTitle(String name) {
    return 'Accessories of $name';
  }

  @override
  String get accessoryDialogCheck =>
      'Is all of it here? Untick what is missing.';

  @override
  String get accessoryDialogCheckout =>
      'Does all of it go along? Untick what stays behind.';

  @override
  String get accessoryDialogCheckin =>
      'Has all of it come back? Untick what is missing.';

  @override
  String get accessoryDialogConfirm => 'Done';

  @override
  String listHowMany(int total) {
    return 'How many of $total?';
  }

  @override
  String get handoutOut => 'Out';

  @override
  String get handoutBack => 'Back';

  @override
  String get handoutEmptyCheckout =>
      'Nothing is booked for this production that you could hand out.';

  @override
  String get handoutEmptyCheckin =>
      'Nothing of yours is booked for this production.';

  @override
  String handoutOthers(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other:
          '$count more units belong to other organizations, which book them themselves.',
      one:
          '1 more unit belongs to another organization, which books it itself.',
    );
    return '$_temp0';
  }

  @override
  String get handoutCancelled =>
      'This production has been cancelled. Nothing more goes out to it.';

  @override
  String get handoutAllOut => 'Everything is out';

  @override
  String get handoutAllBack => 'Everything is back';

  @override
  String handoutOpen(int count) {
    return '$count still open';
  }

  @override
  String handoutRestOf(String name, int count) {
    return 'Also the rest of $name ($count)';
  }

  @override
  String get actionCheckoutUndone => 'Checkout undone';

  @override
  String handoutOthersElsewhere(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count more units on the production are not on this list.',
      one: '1 more unit on the production is not on this list.',
    );
    return '$_temp0';
  }

  @override
  String get handoutTakenBack => 'Taken back · tick to hand out again';

  @override
  String get handoutKitAddition => 'New in the kit, not booked yet';

  @override
  String get listTickKit => 'Tick kit';

  @override
  String kitDialogTitle(String name) {
    return 'Kit $name';
  }

  @override
  String kitScanned(String name, int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$name: $count units',
      one: '$name: 1 unit',
    );
    return '$_temp0';
  }

  @override
  String kitLeftOut(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count units left out',
      one: '1 unit left out',
    );
    return '$_temp0';
  }

  @override
  String get lookupKit => 'Kit';

  @override
  String get actionInspectionDeleted => 'Inspection deleted';

  @override
  String get inspectionHeading => 'DGUV inspection';

  @override
  String get historyInspectionPassed => 'DGUV inspection passed';

  @override
  String get historyInspectionFailed => 'DGUV inspection failed';

  @override
  String historyInspectionDeleted(String date) {
    return 'DGUV inspection of $date deleted';
  }

  @override
  String historyInspectedOn(String date) {
    return 'on $date';
  }

  @override
  String get inspection => 'DGUV inspection';

  @override
  String get inspectionDate => 'Date of inspection';

  @override
  String get inspectionInspector => 'Inspector';

  @override
  String get inspectionInspectorHint => 'Name or company';

  @override
  String get inspectionNotes => 'Notes (optional)';

  @override
  String get inspectionNotesHint =>
      'Saved with every unit inspected in this run';

  @override
  String get inspectionStart => 'Start inspecting';

  @override
  String get inspectionEditSetup => 'Change date or inspector';

  @override
  String get inspectionPassed => 'Passed';

  @override
  String get inspectionFailed => 'Failed';

  @override
  String get inspectionNextResult => 'Result for the next scan';

  @override
  String get inspectionFailedHint =>
      'The next scan is recorded as failed and the unit is marked broken. Then it goes back to passed.';

  @override
  String get inspectionEmpty => 'No unit inspected yet. Scan the first one.';

  @override
  String inspectionTally(int passed, int failed) {
    return '$passed passed · $failed failed';
  }

  @override
  String inspectionNextDue(String date) {
    return 'Next inspection $date';
  }

  @override
  String get inspectionNotTracked => 'No inspection interval';

  @override
  String get inspectionMarkedBroken => 'Marked broken';

  @override
  String get inspectionUndo => 'Undo';

  @override
  String get inspectionUndone => 'Undone';

  @override
  String get inspectionUndoneKeepsBroken =>
      'Inspection deleted. The unit stays marked broken.';

  @override
  String get inspectionAlreadyDeleted =>
      'This inspection has already been deleted.';

  @override
  String get inspectionAlreadyTitle => 'Already inspected';

  @override
  String inspectionAlreadyBody(String name, String result) {
    return '$name was already recorded as \"$result\" in this run. Record it again?';
  }

  @override
  String get inspectionRecordAgain => 'Record again';

  @override
  String get inspectionRetired =>
      'Sold or decommissioned units are not inspected.';

  @override
  String get inspectionForbidden =>
      'Recording inspections needs the Admin role in the organization that owns the unit.';

  @override
  String get inspectionInterval => 'Interval';

  @override
  String inspectionIntervalMonths(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Every $count months',
      one: 'Every month',
    );
    return '$_temp0';
  }

  @override
  String get inspectionNextDueLabel => 'Next inspection';

  @override
  String get inspectionOverdue => 'overdue';

  @override
  String get inspectionDueToday => 'due today';

  @override
  String get inspectionNeverInspected => 'never inspected';

  @override
  String get inspectionRecent => 'Latest inspections';

  @override
  String get caseLabel => 'Print label';

  @override
  String get caseLabelLarge => 'Large · 100×150 mm';

  @override
  String get caseLabelSmall => 'Small · 76×50 mm';

  @override
  String get caseLabelLayoutList => 'List';

  @override
  String get caseLabelLayoutGrid => 'Tiles with pictures';

  @override
  String get caseLabelContentsAuto => 'Contents if they fit';

  @override
  String get caseLabelContentsShow => 'With contents';

  @override
  String get caseLabelContentsHide => 'Name only';

  @override
  String get caseLabelContentsDidNotFit =>
      'The contents do not fit on the small label, so it carries the name only.';

  @override
  String get caseLabelIncludeCase => 'List the case itself';

  @override
  String get caseLabelIncludeCaseHint =>
      'The label sits on this case, so it is left out of the contents by default.';

  @override
  String get caseLabelPreviewHintServer =>
      'Preview rendered by your Technikpool server. The printer may draw fonts slightly differently.';

  @override
  String get caseLabelPrint => 'Print';

  @override
  String caseLabelSent(String printer) {
    return 'Sent to $printer';
  }

  @override
  String get caseLabelOpenLabelary => 'Open in Labelary';

  @override
  String caseLabelPreviewFailed(String detail) {
    return 'No preview: $detail';
  }

  @override
  String get caseLabelPreviewHint =>
      'Preview rendered by labelary.com, which receives the label\'s text. The printer may draw fonts slightly differently.';

  @override
  String get labelPrinter => 'Label printer';

  @override
  String get labelPrinterNone => 'Not set up';

  @override
  String get labelPrinterAddress => 'Printer address';

  @override
  String get labelPrinterHelp =>
      'The printer\'s IP address on this network, optionally with a port (default 9100). It has to understand ZPL — on a Honeywell printer, switch the command language to ZSim.';

  @override
  String get labelPrinterInvalid => 'Not a valid address';

  @override
  String get labelPrinterResolution => 'Resolution';

  @override
  String get labelPrinterCalibrate => 'Calibrate roll';

  @override
  String get labelPrinterCalibrateHint =>
      'After changing to a roll of another size: the printer measures the labels and feeds a few blank ones doing it. Otherwise it runs blank labels out after every print.';

  @override
  String get labelPrinterCalibrating =>
      'Calibrating — the printer feeds a few blank labels';

  @override
  String get labelPrinterTest => 'Test print';

  @override
  String get labelPrinterSetUp => 'Set up printer';

  @override
  String get labelPrinterRemove => 'Remove printer';

  @override
  String labelPrinterUnreachable(String printer, String detail) {
    return 'Cannot reach the printer at $printer: $detail';
  }

  @override
  String labelPrinterTimeout(String printer) {
    return 'The printer at $printer did not respond';
  }

  @override
  String caseLabelPage(int page, int count) {
    return 'Label $page of $count';
  }

  @override
  String get inspectionType => 'Inspection type';

  @override
  String get inspectionExternal => 'Done by an outside firm';

  @override
  String get inspectionExternalHint =>
      'Enter the firm or inspector and their qualification.';

  @override
  String get inspectionOwnHint =>
      'Recorded under your name. Types that need a qualification need one in the unit\'s organization.';

  @override
  String get inspectionExternalShort => 'external';

  @override
  String get inspectionQualification => 'Their qualification';

  @override
  String get inspectionQualificationHint => 'e.g. Elektrofachkraft';

  @override
  String get inspectionOverdueNote => 'Inspection overdue';

  @override
  String inspectionOverdueOf(String types) {
    return 'inspection overdue: $types';
  }

  @override
  String get reportDefect => 'Report a defect';

  @override
  String get defectWhatIsWrong => 'What is wrong?';

  @override
  String get defectHint =>
      'Recorded as a failed visual check. The unit goes into maintenance; taking it back still works.';

  @override
  String get defectReported => 'Defect reported';

  @override
  String get defectReportedDone =>
      'Defect reported · the unit is in maintenance';

  @override
  String get createNew => 'Create new';

  @override
  String get bundle => 'Kit';

  @override
  String get bundleNew => 'New kit';

  @override
  String get bundleNewHint => 'An empty case, filled by scanning';

  @override
  String get bundleName => 'Name';

  @override
  String get bundleCategory => 'Category';

  @override
  String get bundleTag => 'Tag (optional)';

  @override
  String get bundleTagHint => 'Scan the case\'s sticker or type it';

  @override
  String get bundleCaption => 'Description (optional)';

  @override
  String get bundleCreate => 'Create kit';

  @override
  String bundleCreated(String name) {
    return 'Kit $name created';
  }

  @override
  String get bundleEdit => 'Edit kit';

  @override
  String get bundleReadOnly =>
      'Only an admin of its organization can change this kit.';

  @override
  String get bundleScanHint =>
      'Scan a device, or another kit\'s tag, to put it in the kit';

  @override
  String get bundleNoTag => 'No tag';

  @override
  String bundleUnitCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count units',
      one: '1 unit',
    );
    return '$_temp0';
  }

  @override
  String get bundleEmpty => 'Nothing in this kit yet.';

  @override
  String get bundleEmptyEdit =>
      'Nothing in this kit yet. Scan a device to put it in, or add loose units by name.';

  @override
  String get bundleAccessory => 'Accessory';

  @override
  String bundleUnitOut(String production) {
    return 'Out on $production';
  }

  @override
  String bundleScanAdded(String name) {
    return '$name is in the kit';
  }

  @override
  String bundleScanAlreadyIn(String name) {
    return '$name is already in this kit';
  }

  @override
  String get bundleScanIsBundle =>
      'That is a kit\'s own tag. Kits do not go into kits.';

  @override
  String bundleInside(String kit) {
    return 'Inside $kit';
  }

  @override
  String get bundleInnerKits => 'Kits inside';

  @override
  String bundleInnerRemoveQuestion(String name) {
    return 'Take $name out of this kit? It stays where it is, with everything in it.';
  }

  @override
  String get bundleScanUnknown =>
      'The server did not say what happened to this scan.';

  @override
  String get bundleMoveTitle => 'In another kit';

  @override
  String bundleMoveQuestion(String unit, String kit) {
    return '$unit is in kit $kit. Take it out of there and put it in here?';
  }

  @override
  String get bundleMoveConfirm => 'Move here';

  @override
  String bundleMoveSkipped(String unit, String kit) {
    return '$unit stays in $kit';
  }

  @override
  String get bundleRemove => 'Take out';

  @override
  String get bundleRemoveTitle => 'Take out of the kit?';

  @override
  String bundleRemoveQuestion(String name) {
    return 'Take $name out of the kit? The unit stays where it is.';
  }

  @override
  String bundleRemoveWithAccessories(String name, int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Its $count accessories come out with it.',
      one: 'Its accessory comes out with it.',
    );
    return 'Take $name out of the kit? $_temp0';
  }

  @override
  String bundleRemoved(String name) {
    return '$name taken out';
  }

  @override
  String get bundleAddLoose => 'Add loose units';

  @override
  String bundleLooseAdded(int count, String name) {
    return '$count × $name put in the kit';
  }

  @override
  String get add => 'Add';

  @override
  String availableUntagged(int available, int untagged) {
    return '$available available ($untagged without tag)';
  }

  @override
  String get searchMinLength => 'Type at least two letters.';

  @override
  String get countLess => 'One fewer';

  @override
  String get countMore => 'One more';

  @override
  String get handoutAddByName => 'Hand out by name';

  @override
  String get handoutAddHandOut => 'Hand out';

  @override
  String handoutAddedCount(int count, String name) {
    return '$count × $name handed out';
  }

  @override
  String get bundleEditDone => 'Done editing';

  @override
  String get bundleScanViewMode =>
      'Editing is off. Tap the pencil to put units in.';

  @override
  String get done => 'Done';

  @override
  String get deviceNew => 'New device';

  @override
  String get deviceNewHint =>
      'Register units of a product, with or without a label';

  @override
  String get deviceProduct => 'Product';

  @override
  String get deviceProductSearch => 'Search the catalogue';

  @override
  String get deviceProductChange => 'Change';

  @override
  String get deviceProductNew => 'New product';

  @override
  String get deviceProductSearchInstead => 'Search the catalogue instead';

  @override
  String get deviceProductName => 'Product name';

  @override
  String get deviceManufacturer => 'Manufacturer (optional)';

  @override
  String deviceProductCreated(String name) {
    return 'Product $name created';
  }

  @override
  String get deviceLocation => 'Location';

  @override
  String get deviceBundle => 'Into kit (optional)';

  @override
  String get deviceNoBundle => 'No kit';

  @override
  String get deviceModeScan => 'Scan labels';

  @override
  String get deviceModeUntagged => 'Without label';

  @override
  String get deviceScanHint => 'Every scanned label becomes a new unit.';

  @override
  String get deviceScanOtherMode =>
      'Switch to “Scan labels” to register by scanning.';

  @override
  String get deviceUntaggedCount => 'How many?';

  @override
  String deviceRegisterUntagged(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Register $count units',
      one: 'Register 1 unit',
    );
    return '$_temp0';
  }

  @override
  String deviceRegisteredUntagged(int count) {
    return '$count × without label';
  }

  @override
  String deviceRegistered(int count) {
    return 'Registered ($count)';
  }

  @override
  String get deviceNeedsProduct => 'Pick a product first.';

  @override
  String get deviceNeedsNewProduct =>
      'Give the new product a name and a category.';

  @override
  String get deviceNeedsLocation => 'Pick a location first.';

  @override
  String get inventoryBundleView => 'Bundle View';

  @override
  String get inventoryAllProducts => 'All Products';

  @override
  String get inventoryAllDevices => 'All Devices';

  @override
  String get productScanViewMode =>
      'Nothing was changed. To tag units, choose “Tag units” in the ⋮ menu.';

  @override
  String get productTagDone => 'Done assigning tags';

  @override
  String get inventorySearch => 'Search, or enter a tag';

  @override
  String get actionSwapped => 'Swapped places';

  @override
  String swapIn(String partner, String place) {
    return 'Swapped in for $partner ($place)';
  }

  @override
  String swapPartnerMoved(String partner, String place) {
    return '$partner now belongs to $place';
  }

  @override
  String swapPartnerLoose(String partner) {
    return '$partner is now loose';
  }

  @override
  String historySwapNow(String partner, String place) {
    return 'With $partner, now in $place';
  }

  @override
  String historySwapLoose(String partner) {
    return 'With $partner, now loose';
  }

  @override
  String packCase(String title) {
    return 'Case $title';
  }

  @override
  String packCaseInside(String number) {
    return 'in case $number';
  }

  @override
  String get packCaseOpenNote => 'open';

  @override
  String get packLoose => 'Loose';

  @override
  String packOpenBanner(String title) {
    return 'Packing into case $title';
  }

  @override
  String get packOpenHint =>
      'What you scan goes into it and out with it. Scan another case to switch.';

  @override
  String get packClose => 'Close case';

  @override
  String get packOpen => 'Pack into this case';

  @override
  String packOpened(String title) {
    return 'Case $title is open';
  }

  @override
  String get packScanNext => 'What you scan now goes into it.';

  @override
  String get packChoiceTitle => 'Another case';

  @override
  String packChoiceQuestion(String open, String scanned) {
    return 'Case $open is open. Does case $scanned go into it, or do you want to pack case $scanned now?';
  }

  @override
  String get packChoiceInto => 'Put it in';

  @override
  String get packChoiceSwitch => 'Open it instead';

  @override
  String packNested(String inner, String outer) {
    return 'Case $inner is in case $outer';
  }

  @override
  String packInto(String number) {
    return 'Into case $number';
  }

  @override
  String packTakeOut(String number) {
    return 'Take out of case $number';
  }

  @override
  String packReturned(String title) {
    return 'Returned: case $title';
  }

  @override
  String get packReturnedQuestion =>
      'The case is back. Is all of this back in it? Untick what is missing; it stays out.';

  @override
  String get packNothingElse => 'Nothing else is in it.';

  @override
  String packStaysOut(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count entries stay out',
      one: '1 entry stays out',
    );
    return '$_temp0';
  }

  @override
  String get packAllBack => 'Everything in it is back.';

  @override
  String get errorNotAPackCase => 'That is no pack case on this production.';

  @override
  String get errorPackCircle =>
      'A case cannot go into itself or into something packed inside it.';

  @override
  String bundleNumberFromCase(String number) {
    return 'Number: $number';
  }

  @override
  String bundleExtraCases(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other:
          '$count more containers in it — the lowest unit number is its case',
      one: '1 more container in it — the lowest unit number is its case',
    );
    return '$_temp0';
  }

  @override
  String caseOfKit(String kit) {
    return 'Case of $kit';
  }

  @override
  String kitSwapIn(String replaced, String kit) {
    return 'Instead of $replaced · booking moved to $kit';
  }

  @override
  String get actionKitReplaced => 'Kit replaced';

  @override
  String historyKitTookOver(String kit) {
    return 'Booking taken over from $kit';
  }

  @override
  String historyKitReleased(String kit) {
    return '$kit went out instead';
  }

  @override
  String errorKitStarted(String kit) {
    return '$kit has already been started — scan the units one by one.';
  }

  @override
  String errorKitNotInterchangeable(String kit, String scanned) {
    return '$kit is booked, and $scanned holds a unit marked not interchangeable — scan $kit instead.';
  }

  @override
  String errorKitUnavailable(String kit, String scanned) {
    return '$kit is booked, and $scanned is out or booked elsewhere at the same time — scan $kit instead.';
  }
}
