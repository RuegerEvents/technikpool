// coverage:ignore-file
// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, unused_import, invalid_annotation_target, unnecessary_import

import 'package:dio/dio.dart';
import 'package:retrofit/retrofit.dart';

import '../models/equipment_insurance_request.dart';
import '../models/equipment_price_request.dart';
import '../models/equipment_value.dart';
import '../models/equipment_value_row.dart';
import '../models/insurance_list.dart';

part 'equipment_value_client.g.dart';

@RestApi()
abstract class EquipmentValueClient {
  factory EquipmentValueClient(Dio dio, {String? baseUrl}) = _EquipmentValueClient;

  /// The organization's products with units, price and value.
  ///
  /// One row per product the organization holds active units of. A product.
  /// without a price has `price`, `value` and `insuredValue` null — the.
  /// rows to fill in.
  @GET('/api/v1/organizations/{organizationId}/equipment-value')
  Future<EquipmentValue> getEquipmentValue({
    @Path('organizationId') required String organizationId,
  });

  /// Every insured unit, with serial number, purchase date and new value.
  ///
  /// The insurance list the web exports: one row per active unit that is.
  /// insured, in category order. A unit whose product has no price is.
  /// listed with `price` null.
  @GET('/api/v1/organizations/{organizationId}/insurance-list')
  Future<InsuranceList> getInsuranceList({
    @Path('organizationId') required String organizationId,
  });

  /// Set or clear the organization's net purchase price for a product
  @PUT('/api/v1/organizations/{organizationId}/products/{productId}/price')
  Future<EquipmentValueRow> setEquipmentPrice({
    @Path('organizationId') required String organizationId,
    @Path('productId') required String productId,
    @Body() required EquipmentPriceRequest body,
  });

  /// Whether the organization insures a product
  @PUT('/api/v1/organizations/{organizationId}/products/{productId}/insurance')
  Future<EquipmentValueRow> setEquipmentInsurance({
    @Path('organizationId') required String organizationId,
    @Path('productId') required String productId,
    @Body() required EquipmentInsuranceRequest body,
  });
}
