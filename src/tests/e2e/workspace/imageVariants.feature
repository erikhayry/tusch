Feature: Portrait and landscape variants of a panel image

  @REQ-103-2
  Scenario Outline: A panel image is generated once per variant the image format asks for
    Given I made a comic from the article "https://example.com/article"
    And I set its image format to "<format>"
    And I created the first panel's image
    When I open panel 1
    Then panel 1 has <images>, with head crops next to its lines

    Examples:
      | format                 | images                           |
      | Portrait and landscape | a landscape and a portrait image |
      | Portrait only          | only a portrait image            |
      | Landscape only         | only a landscape image           |

  @REQ-103-3
  Scenario Outline: A panel image keeps the variant that succeeded
    Given I made a comic from the article "https://example.com/article"
    And I set its image format to "Portrait and landscape"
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
      | format                 | check                                                     |
      | Portrait and landscape | the stage has the tabs "Portrait" and "Landscape"         |
      | Portrait only          | the stage shows the portrait image, with no variant tabs  |
      | Landscape only         | the stage shows the landscape image, with no variant tabs |

  @REQ-279-1
  Scenario Outline: The stage offers to create a missing image variant
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has <image> and the comic is now "Portrait and landscape"
    When I open panel 1 <and>
    Then <result>

    Examples:
      | image                            | and                                                                      | result                                                                |
      | a "Portrait only" image          | , choose the "Landscape" tab and create the landscape image              | both images show, and the portrait image is the same file as before  |
      | a "Landscape only" image         | , choose the "Portrait" tab and create the portrait image                | both images show, and the landscape image is the same file as before |
      | a "Portrait only" image          | , choose the "Landscape" tab and create the landscape image, which fails | the generation fails, and the panel image and its files are unchanged |
      | a "Portrait and landscape" image | and look at both tabs                                                    | no "Create … image" button is offered                                 |
      | no image                         | and look at the stage                                                    | no "Create … image" button is offered                                 |

  @REQ-279-2
  Scenario Outline: Either variant of a panel image can be removed alone
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "Portrait and landscape" image and the comic is now "Portrait and landscape"
    When I open panel 1, choose the "<Removed>" tab and press "Remove this version"
    Then only the <kept> image is left, the <removed> file is deleted, and nothing is offered to restore

    Examples:
      | Removed   | removed   | kept      |
      | Landscape | landscape | portrait  |
      | Portrait  | portrait  | landscape |

  @REQ-279-3
  Scenario Outline: Character crops follow the variant that is created or removed
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "<made as>" image and the comic is now "Portrait and landscape"
    When I open panel 1 and <action>
    Then panel 1's character crops are all new, the heads next to its lines are those crops, and the old crop files are deleted

    Examples:
      | made as                | action                    |
      | Landscape only         | create the portrait image |
      | Portrait and landscape | remove the portrait image |
