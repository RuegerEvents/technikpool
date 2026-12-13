// coverage:ignore-file
// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, unused_import, invalid_annotation_target, unnecessary_import

import 'package:json_annotation/json_annotation.dart';

part 'equipment_insurance_request.g.dart';

@JsonSerializable()
class EquipmentInsuranceRequest {
  const EquipmentInsuranceRequest({
    required this.insured,
  });
  
  factory EquipmentInsuranceRequest.fromJson(Map<String, Object?> json) => _$EquipmentInsuranceRequestFromJson(json);
  
  final bool insured;

  Map<String, Object?> toJson() => _$EquipmentInsuranceRequestToJson(this);
}
