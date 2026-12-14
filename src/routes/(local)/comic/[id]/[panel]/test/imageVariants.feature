Feature: Portrait and landscape variants of a panel image

  @REQ-103-2
  Scenario Outline: A panel image is generated once per variant the image format asks for
    Given I made a comic from the article "https://example.com/article"
    And I set its image format to "<format>"
    And I created the first panel's image
    When I open panel 1
    Then panel 1 has <images>, with head crops next to its lines

    Examples:
      | format                 | images                            |
      | Portrait and landscape | a landscape and a portrait image  |
      | Portrait only          | only a portrait image             |
      | Landscape only         | only a landscape image            |

  @REQ-103-3
  Scenario Outline: A panel image keeps the variant that succeeded
    Given I made a comic from the article "https://example.com/article"
    And I set its image format to "Portrait and landscape"
    When I open panel 1 and add its image while <failing> fails
    Then <result>

    Examples:
      | failing             | result                                                                                         |
      | the landscape image | only the portrait image is saved, also after a reload, and the error says the landscape image failed |
      | the portrait image  | only the landscape image is saved, also after a reload, and the error says the portrait image failed |
      | every image         | the generation fails and nothing is saved                                                      |

  @REQ-103-4
  Scenario Outline: The panel page labels each stored variant of the panel image
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "<format>" image and the comic is now "<format>"
    When I open panel 1
    Then its images are captioned <captions>

    Examples:
      | format                 | captions                  |
      | Portrait and landscape | "Landscape" and "Portrait" |
      | Portrait only          | "Portrait" only           |
      | Landscape only         | "Landscape" only          |

  @REQ-279-1
  Scenario Outline: A panel page offers to create a missing image variant
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has <image> and the comic is now "<now>"
    When I open panel 1 <and>
    Then <result>

    Examples:
      | image                       | now                    | and                                             | result                                                                                   |
      | a "Portrait only" image     | Portrait and landscape | and create the landscape image                  | both images show, and the portrait image is the same file as before                      |
      | a "Landscape only" image    | Portrait and landscape | and create the portrait image                   | both images show, and the landscape image is the same file as before                     |
      | a "Portrait only" image     | Portrait and landscape | and create the landscape image, which fails     | the generation fails, and the panel image and its files are unchanged                    |
      | a "Portrait and landscape" image | Portrait and landscape | and look at its image section             | no "Create … image" button is offered                                                    |
      | no image                    | Portrait and landscape | and look at its image section                   | no "Create … image" button is offered                                                    |
      | a "Portrait only" image     | Portrait only          | and switch it to "Landscape"                    | "Create landscape image" shows in its place, and the comic is still "Portrait only" after a reload |
      | a "Landscape only" image    | Landscape only         | and switch it to "Portrait"                     | "Create portrait image" shows in its place, and the comic is still "Landscape only" after a reload |

  @REQ-279-2
  Scenario Outline: Either variant of a panel image can be removed alone
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "Portrait and landscape" image and the comic is now "Portrait and landscape"
    When I open panel 1 and remove the <removed> image
    Then only the <kept> image is left, the <removed> file is deleted, and "Remove image" applies with no restore point

    Examples:
      | removed   | kept      |
      | landscape | portrait  |
      | portrait  | landscape |

  @REQ-279-3
  Scenario Outline: Character crops follow the variant that is created or removed
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "<made as>" image and the comic is now "Portrait and landscape"
    When I open panel 1 and <action>
    Then panel 1's character crops are all new, the heads next to its lines are those crops, and the old crop files are deleted

    Examples:
      | made as                | action                       |
      | Landscape only         | create the portrait image    |
      | Portrait and landscape | remove the portrait image    |
