Feature: Cover and settings on a phone

  @REQ-1109-1
  Scenario Outline: Closing the cover's settings gives focus back to the cover
    Given I am editing a comic on a phone
    And I opened "Cover and settings" from the list of panels
    When I close it with <how>
    Then focus is on the cover on the canvas

    Examples:
      | how     |
      | "Close" |
      | Escape  |
