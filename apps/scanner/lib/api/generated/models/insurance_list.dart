// coverage:ignore-file
// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, unused_import, invalid_annotation_target, unnecessary_import

import 'package:json_annotation/json_annotation.dart';

import 'insured_unit.dart';

part 'insurance_list.g.dart';

@JsonSerializable()
class InsuranceList {
  const InsuranceList({
    required this.units,
  });
  
  factory InsuranceList.fromJson(Map<String, Object?> json) => _$InsuranceListFromJson(json);
  
  final List<InsuredUnit> units;

  Map<String, Object?> toJson() => _$InsuranceListToJson(this);
}
