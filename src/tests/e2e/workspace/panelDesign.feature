Feature: Panel design

  @REQ-018
  Scenario Outline: Generated panel images produce character crops
    Given I made a comic from the article "https://example.com/article"
    And its format is "<format>"
    When I open panel 1 and add its image
    Then every character who speaks in panel 1 has a head and a full-body crop from it, and each line shows its speaker's head, also after a reload

    Examples:
      | format                        |
      | Pages                         |
      | Panels                        |
      | Landscape only, saved earlier |
