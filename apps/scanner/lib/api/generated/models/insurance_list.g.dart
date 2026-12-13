// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'insurance_list.dart';

// **************************************************************************
// JsonSerializableGenerator
// **************************************************************************

InsuranceList _$InsuranceListFromJson(Map<String, dynamic> json) =>
    InsuranceList(
      units: (json['units'] as List<dynamic>)
          .map((e) => InsuredUnit.fromJson(e as Map<String, dynamic>))
          .toList(),
    );

Map<String, dynamic> _$InsuranceListToJson(InsuranceList instance) =>
    <String, dynamic>{'units': instance.units};
