Feature: Portrait and landscape variants of a panel image

  @REQ-103-2
  Scenario Outline: A panel image is generated once per variant the image format asks for
    Given I made a comic from the article "https://example.com/article"
    And its format is "<format>"
    And I created the first panel's image
    When I open panel 1
    Then panel 1 has <images>, with head crops next to its lines

    Examples:
      | format                        | images                           |
      | Pages                         | a landscape and a portrait image |
      | Panels                        | only a portrait image            |
      | Landscape only, saved earlier | only a landscape image           |

  @REQ-103-3
  Scenario Outline: A panel image keeps the variant that succeeded
    Given I made a comic from the article "https://example.com/article"
    And I set its image format to "Pages"
    And I switched off "Check after drawing" in Settings, opened over the comic
    When I open panel 1 and add its image while <failing> fails
    Then <result>

    Examples:
      | failing             | result                                                                                                |
      | the landscape image | only the portrait image is saved, also after a reload, and the error says the landscape image failed |
      | the portrait image  | only the landscape image is saved, also after a reload, and the error says the portrait image failed |
      | every image         | the generation fails and nothing is saved                                                             |

  @REQ-103-4
  Scenario Outline: The stage shows each stored variant of the panel image
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "<format>" image and the comic is now "<format>"
    When I open panel 1
    Then <check>

    Examples:
      | format                        | check                                                     |
      | Pages                         | the stage has the tabs "Portrait" and "Landscape"         |
      | Panels                        | the stage shows the portrait image, with no variant tabs  |
      | Landscape only, saved earlier | the stage shows the landscape image, with no variant tabs |

  @REQ-279-3
  Scenario Outline: Character crops follow the variant that is created or removed
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "<made as>" image and the comic is now "Pages"
    When I open panel 1 and <action>
    Then panel 1's character crops are all new, the heads next to its lines are those crops, and the old crop files are deleted

    Examples:
      | made as                       | action                    |
      | Landscape only, saved earlier | create the portrait image |
      | Pages                         | remove the portrait image |
