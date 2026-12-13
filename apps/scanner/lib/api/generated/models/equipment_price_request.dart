// coverage:ignore-file
// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, unused_import, invalid_annotation_target, unnecessary_import

import 'package:json_annotation/json_annotation.dart';

part 'equipment_price_request.g.dart';

@JsonSerializable()
class EquipmentPriceRequest {
  const EquipmentPriceRequest({
    required this.netPurchasePrice,
  });
  
  factory EquipmentPriceRequest.fromJson(Map<String, Object?> json) => _$EquipmentPriceRequestFromJson(json);
  
  /// EUR, net. Null clears the price.
  final num? netPurchasePrice;

  Map<String, Object?> toJson() => _$EquipmentPriceRequestToJson(this);
}
